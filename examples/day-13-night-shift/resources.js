import { Resource, databases, transaction, server } from "harper";
import { randomBytes, createHash } from "node:crypto";
import {
  initial,
  action,
  tick,
  snapshot,
  fail,
  serviceCells,
} from "./lib/domain.js";
import { venues } from "./lib/venues.js";
import { network, bounds, snap, route } from "./lib/roads.js";
import {
  CITY_ID,
  MAX_VISITORS,
  PRESENCE_MS,
  OWNER_LEASE_MS,
  presenceInput,
  cityAction,
  releaseAbandoned,
} from "./lib/city.js";
import { nightNode } from "./lib/routing.js";
const {
  NightShift: Session,
  NightShiftQuota: Quota,
  NightCity: City,
  NightVisitor: Visitor,
} = databases.advent_day13;
const tableFor = (id) => (id === CITY_ID ? City : Session);
function authoritative() {
  if (!["local", "primary"].includes(nightNode(server.hostname)))
    fail(
      "The shared city is available only through its authoritative node.",
      503,
    );
}
async function members() {
  const rows = [];
  for await (const row of Visitor.search({ limit: MAX_VISITORS })) {
    const v = unpack(row);
    if (v) rows.push({ ...v, recordId: row.id });
  }
  return rows;
}
async function visible(s, key) {
  const state = snapshot(s);
  if (!s.shared) return state;
  const all = await members(),
    viewer = all.find((v) => v.recordId === key);
  return {
    ...state,
    viewer: viewer ? { id: viewer.id, label: viewer.label } : null,
    visitors: all
      .filter((v) => Date.now() - v.lastSeen < PRESENCE_MS)
      .map(({ recordId, ...v }) => v),
  };
}

const json = (data) => ({
  data,
  headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" },
});
const unpack = (row) => (row?.payload ? JSON.parse(row.payload) : null);
const hash = (key) => createHash("sha256").update(key).digest("hex");
function credential(ctx) {
  const k = ctx.headers?.get?.("x-night-key") ?? ctx.headers?.["x-night-key"];
  if (!/^[a-f0-9]{48}$/.test(k || "")) fail("Start or reopen your shift.", 403);
  return hash(k);
}
async function authorize(s, key) {
  authoritative();
  if (s?.shared) {
    const v = unpack(await Visitor.get(key));
    if (!v || Date.now() - v.lastSeen >= OWNER_LEASE_MS)
      fail("Your city session disconnected. Join again to continue.", 410);
    return v;
  }
  if (!s || s.expiresAt <= Date.now())
    fail("This shift has expired. Start a new shift.", 410);
  if (s.ownerHash !== key) fail("This key cannot access that shift.", 403);
}
function validId(id) {
  if (!/^[a-f0-9]{24}$/.test(id || "")) fail("Invalid shift.");
  return id;
}
// Node-local record locks serialize the whole bounded shift across worker threads.
// This preview is single-node; do not claim cross-region reservation guarantees.
async function mutate(id, fn) {
  return transaction({}, async () => {
    const row = await tableFor(id).lock(id, { timeout: 5000, scope: "node" }),
      s = unpack(row);
    const changed = await fn(s);
    if (changed) {
      row.update({ payload: JSON.stringify(s) });
      await row.save();
    }
    return s;
  });
}
export class NightStart extends Resource {
  static path = "/day/13/api/start";
  allowCreate() {
    return true;
  }
  async post() {
    authoritative();
    return transaction({}, async () => {
      const row = await Quota.lock("creation", {
          timeout: 5000,
          scope: "node",
        }),
        now = Date.now(),
        day = Math.floor(now / 86400000);
      let q = unpack(row) || { day, count: 0 };
      if (q.day !== day) q = { day, count: 0 };
      if (q.count >= 100) fail("Today’s shift allowance is full.", 429);
      let active = 0;
      for await (const row of Session.search({ limit: 101 })) {
        const s = unpack(row);
        if (s?.expiresAt > now) active++;
      }
      if (active >= 20)
        fail("All 20 demo shifts are in use. Try again later.", 429);
      q.count++;
      row.update({ payload: JSON.stringify(q) });
      await row.save();
      const id = randomBytes(12).toString("hex"),
        key = randomBytes(24).toString("hex"),
        s = {
          ...initial(now, randomBytes(4).readUInt32LE()),
          ownerHash: hash(key),
        };
      await Session.put(id, { id, payload: JSON.stringify(s) });
      return json({ id, key, state: snapshot(s) });
    });
  }
}
export class NightState extends Resource {
  static path = "/day/13/api/state/:id";
  allowRead() {
    return true;
  }
  async get() {
    const key = credential(this.getContext()),
      s = unpack(await tableFor(this.getId()).get(validId(this.getId())));
    await authorize(s, key);
    return json(await visible(s, key));
  }
}
export class NightAction extends Resource {
  static path = "/day/13/api/action";
  allowCreate() {
    return true;
  }
  async post(body) {
    const input = await body,
      key = credential(this.getContext());
    validId(input?.id);
    const s = await mutate(input.id, async (s) => {
      const visitor = await authorize(s, key);
      return s.shared ? cityAction(s, input, visitor) : action(s, input);
    });
    return json(await visible(s, key));
  }
}
export class NightDestination extends Resource {
  static path = "/day/13/api/destination";
  allowCreate() {
    return true;
  }
  async post(body) {
    const input = await body,
      key = credential(this.getContext());
    validId(input?.id);
    if (Object.keys(input).some((k) => !["id", "rider", "point"].includes(k)))
      fail("Unexpected destination fields.");
    const s = unpack(await tableFor(input.id).get(input.id));
    await authorize(s, key);
    const r = s.people.find((r) => r.id === input.rider);
    if (!r || r.state !== "ready") fail("Choose an available rider.", 409);
    const target = snap(input.point),
      path = route(r.pos, target.pos);
    return json({
      ...target,
      route: path,
      fare: Math.round((5 + path.metres * 0.003) * 100),
    });
  }
}
export class NightNetwork extends Resource {
  static path = "/day/13/api/network";
  allowRead() {
    return true;
  }
  get() {
    return {
      data: { network, bounds, cells: serviceCells, venues },
      headers: { "Cache-Control": "no-cache" },
    };
  }
}
export class NightJoin extends Resource {
  static path = "/day/13/api/city/join";
  allowCreate() {
    return true;
  }
  async post() {
    authoritative();
    return transaction({}, async () => {
      const gate = await Quota.lock("city-members", {
        timeout: 5000,
        scope: "node",
      });
      const now = Date.now();
      let all = await members();
      for (const v of all)
        if (now - v.lastSeen >= OWNER_LEASE_MS)
          await Visitor.delete(v.recordId);
      all = all.filter((v) => now - v.lastSeen < OWNER_LEASE_MS);
      let existingKey;
      try {
        existingKey = credential(this.getContext());
      } catch {}
      let visitor = all.find((v) => v.recordId === existingKey),
        key = null;
      if (!visitor) {
        if (all.length >= MAX_VISITORS)
          fail(
            "The shared city has 20 visitors right now. Please try again shortly.",
            429,
          );
        key = randomBytes(24).toString("hex");
        const id = randomBytes(6).toString("hex");
        visitor = {
          id,
          label: "Visitor " + id.slice(-4).toUpperCase(),
          cursor: null,
          rider: null,
          mode: "browsing",
          lastSeen: now,
        };
        await Visitor.put(hash(key), {
          id: hash(key),
          payload: JSON.stringify(visitor),
        });
      } else {
        visitor.lastSeen = now;
        const { recordId, ...stored } = visitor;
        await Visitor.put(existingKey, {
          id: existingKey,
          payload: JSON.stringify(stored),
        });
      }
      const city = await City.lock(CITY_ID, { timeout: 5000, scope: "node" });
      let s = unpack(city);
      if (!s) {
        s = {
          ...initial(now, 913),
          shared: true,
          expiresAt: Number.MAX_SAFE_INTEGER,
        };
        city.update({ payload: JSON.stringify(s) });
        await city.save();
      }
      return json({
        id: CITY_ID,
        ...(key ? { key } : {}),
        state: await visible(s, key ? hash(key) : existingKey),
      });
    });
  }
}
export class NightPresence extends Resource {
  static path = "/day/13/api/presence";
  allowCreate() {
    return true;
  }
  async post(body) {
    authoritative();
    const key = credential(this.getContext()),
      input = presenceInput(await body);
    await transaction({}, async () => {
      const row = await Visitor.lock(key, { timeout: 5000, scope: "node" }),
        v = unpack(row),
        now = Date.now();
      if (!v || now - v.lastSeen >= OWNER_LEASE_MS)
        fail("Join the city again.", 410);
      if (now - v.lastSeen < 200) return;
      row.update({
        payload: JSON.stringify({ ...v, ...input, lastSeen: now }),
      });
      await row.save();
    });
    return json({ ok: true });
  }
}
let streams = 0;
export class NightEvents extends Resource {
  static path = "/day/13/api/events/:id";
  allowRead() {
    return true;
  }
  connect() {
    const id = validId(this.getId()),
      ctx = this.getContext(),
      key = credential(ctx);
    return (async function* () {
      if (streams >= 40) fail("Live connections are full. Retry shortly.", 429);
      await authorize(unpack(await tableFor(id).get(id)), key);
      streams++;
      let iterator, timer;
      const close = () => iterator?.return?.();
      try {
        iterator = (await tableFor(id).subscribe({ id, omitCurrent: true }))[
          Symbol.asyncIterator
        ]();
        timer = setTimeout(close, 25000);
        ctx.signal?.addEventListener("abort", close, { once: true });
        yield { data: await visible(unpack(await tableFor(id).get(id)), key) };
        while (!(await iterator.next()).done) {
          const s = unpack(await tableFor(id).get(id));
          await authorize(s, key);
          yield { data: await visible(s, key) };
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
let running = false;
async function processDue() {
  if (running) return;
  running = true;
  try {
    if (!["local", "primary"].includes(nightNode(server.hostname))) return;
    const all = await members(),
      city = unpack(await City.get(CITY_ID));
    if (
      city &&
      (all.some((v) => Date.now() - v.lastSeen < PRESENCE_MS) ||
        city.cars.some((c) => c.state !== "free") ||
        (city.driverCall && city.driverCall.joined < city.driverCall.target) ||
        city.rushes?.some((r) => r.target && r.emitted < r.target) ||
        city.people.some((r) => ["offer", "waiting"].includes(r.state)))
    ) {
      await mutate(CITY_ID, (s) => {
        const released = releaseAbandoned(s, all);
        return tick(s) || released;
      });
    }
    for await (const row of Session.search({ limit: 100 })) {
      const s = unpack(row),
        now = Date.now();
      if (!s || s.expiresAt <= now || now - s.lastTick < 450) continue;
      await mutate(
        row.id,
        (current) => current && current.expiresAt > Date.now() && tick(current),
      );
    }
  } catch (e) {
    console.error("Day 13 tick:", e.statusCode || e.message);
  } finally {
    running = false;
  }
}
setInterval(processDue, 500).unref();
