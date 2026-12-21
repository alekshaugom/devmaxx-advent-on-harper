import { sessionLock, ownsSessions } from "../../shared/session-owner.js";
import { Resource, server, databases, transaction } from "harper";
import { randomBytes, createHash } from "node:crypto";
import { initial, fail, action, claim, finish } from "./lib/domain.js";
const { DispatchSession: Session, DispatchQuota: Quota } =
  databases.advent_day08;
const unpack = (row) => (row?.payload ? JSON.parse(row.payload) : null);
const secret = () => randomBytes(24).toString("hex");
const hash = (s) => createHash("sha256").update(s).digest("hex");
const json = (data) => ({
  status: 200,
  data,
  headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" },
});
function credential(ctx) {
  const key =
    ctx.headers?.get?.("x-dispatch-key") ?? ctx.headers?.["x-dispatch-key"];
  if (!/^[a-f0-9]{48}$/.test(key || ""))
    fail("Open your demo or private inbox link.", 403);
  return hash(key);
}
function authorize(s, key, write = false) {
  if (!s || s.expiresAt <= Date.now())
    fail("This demo expired. Start a new one.", 410);
  if (
    key !== s.ownerHash &&
    (write || (key !== s.readerHash && key !== s.customerHash))
  )
    fail("This link cannot access that demo.", 403);
}
function snapshot(s, key) {
  const { ownerHash, readerHash, customerHash, ...visible } = s;
  if (key === ownerHash || !s.version)
    return { ...visible, canAcknowledge: key === ownerHash };
  // Reader/customer views are scoped on the server, not merely hidden in the UI.
  return {
    version: s.version,
    orderId: s.orderId,
    expiresAt: s.expiresAt,
    jobs: s.jobs.filter((j) => j.orderId === s.orderId),
    inbox: s.inbox.filter((j) => j.orderId === s.orderId),
    log: [],
    activeRequestId: s.activeRequestId,
    acknowledgedAt: s.acknowledgedAt,
    canAcknowledge: key === customerHash,
    duplicates: 0,
  };
}
async function mutate(id, fn) {
  return transaction({}, async () => {
    const row = await Session.lock(id, sessionLock(server.hostname, 5000));
    const s = unpack(row);
    const result = await fn(s);
    if (result?.changed) {
      row.update({ payload: JSON.stringify(s) });
      await row.save();
    }
    return result;
  });
}
export class DispatchStart extends Resource {
  static path = "/day/8/api/start";
  allowCreate() {
    return true;
  }
  async post() {
    return transaction({}, async () => {
      const row = await Quota.lock("creation", sessionLock(server.hostname, 5000));
      const day = Math.floor(Date.now() / 86400000);
      let q = unpack(row) || { day, count: 0 };
      if (q.day !== day) q = { day, count: 0 };
      if (q.count >= 100)
        fail("The daily demo allowance is full. Try tomorrow.", 429);
      q.count++;
      row.update({ payload: JSON.stringify(q) });
      await row.save();
      const id = randomBytes(12).toString("hex"),
        owner = secret(),
        reader = secret(),
        customer = secret();
      const s = {
        ...initial(),
        ownerHash: hash(owner),
        readerHash: hash(reader),
        customerHash: hash(customer),
      };
      await Session.put(id, { id, payload: JSON.stringify(s) });
      return json({ id, owner, reader, customer });
    });
  }
}
export class DispatchState extends Resource {
  static path = "/day/8/api/state/:id";
  allowRead() {
    return true;
  }
  async get() {
    const s = unpack(await Session.get(this.getId()));
    authorize(s, credential(this.getContext()));
    return json(snapshot(s, credential(this.getContext())));
  }
}
export class DispatchAction extends Resource {
  static path = "/day/8/api/action";
  allowCreate() {
    return true;
  }
  async post(body) {
    const input = await body,
      key = credential(this.getContext());
    if (!/^[a-f0-9]{24}$/.test(input.id || "")) fail("Start a demo first.");
    await mutate(input.id, (s) => {
      authorize(s, key);
      if (
        key !== s.ownerHash &&
        !(key === s.customerHash && input.action === "acknowledge")
      )
        fail("This link cannot change the delivery desk.", 403);
      action(s, input);
      return { changed: true };
    });
    return json({ ok: true });
  }
}
let streams = 0;
export class DispatchEvents extends Resource {
  static path = "/day/8/api/events/:id";
  allowRead() {
    return true;
  }
  connect() {
    const id = this.getId(),
      ctx = this.getContext(),
      key = credential(ctx);
    return (async function* () {
      if (streams >= 20) fail("Live updates are busy. Reconnect shortly.", 429);
      authorize(unpack(await Session.get(id)), key);
      streams++;
      let iterator, timer;
      const close = () => iterator?.return?.();
      try {
        iterator = (await Session.subscribe({ id, omitCurrent: true }))[
          Symbol.asyncIterator
        ]();
        timer = setTimeout(close, 30000);
        ctx.signal?.addEventListener("abort", close, { once: true });
        yield { data: { ready: true } };
        while (!(await iterator.next()).done) {
          authorize(unpack(await Session.get(id)), key);
          yield { data: { changed: true } };
        }
      } finally {
        clearTimeout(timer);
        ctx.signal?.removeEventListener("abort", close);
        await close();
        streams--;
      }
    })();
  }
}
// Only the owner’s Harper threads run this bounded scan. Record locks and expiring claims
// coordinate them. Stored work survives a restart; the interval itself is not durable.
let running = false;
async function processDue() {
  if (!ownsSessions(server.hostname)) return;
  if (running) return;
  running = true;
  try {
    for await (const row of Session.search({ limit: 100 })) {
      const s = unpack(row);
      const now = Date.now();
      if (!s || s.expiresAt <= now || s.paused) continue;
      // An idle inbox does not need a record lock. This is only a scan hint;
      // eligibility is rechecked under the authoritative lock below.
      if (
        !s.jobs.some(
          (j) =>
            (j.status === "processing" && j.leaseUntil <= now) ||
            (j.status === "pending" &&
              j.nextAt <= now &&
              (j.kind === "urgent" ||
                ((j.kind !== "campaign" || !s.quiet) &&
                  s.nextCampaign <= now))),
        )
      )
        continue;
      const result = await mutate(row.id, (current) => {
        if (!current || current.expiresAt <= Date.now())
          return { changed: false, batch: [] };
        return claim(current, Date.now(), secret());
      });
      for (const work of result.batch) {
        // A short simulated provider latency leaves a real persisted claim in flight.
        await new Promise((resolve) => setTimeout(resolve, 150));
        await mutate(row.id, (current) => ({
          changed:
            !!current &&
            current.expiresAt > Date.now() &&
            finish(current, work, Date.now()),
        }));
      }
    }
  } catch (error) {
    console.error("Day 8 processing:", error.statusCode || "storage error");
  } finally {
    running = false;
  }
}
const timer = setInterval(processDue, 400);
timer.unref();
void processDue();
