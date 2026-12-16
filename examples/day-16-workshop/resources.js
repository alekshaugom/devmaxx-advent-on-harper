import { Resource, databases, transaction } from "harper";
import { createHash, randomBytes } from "node:crypto";
import {
  initial,
  fail,
  validateFrames,
  ingest,
  processBatch,
  control,
  snapshot,
} from "./lib/pipeline.js";
const { WorkshopShift: Shift, WorkshopAdmission: Admission } =
  databases.advent_day16;
const hash = (value) => createHash("sha256").update(value).digest("hex");
const unpack = (row) => (row?.payload ? JSON.parse(row.payload) : null);
const json = (data) => ({ data, headers: { "Cache-Control": "no-store" } });
const header = (ctx, name) => ctx.headers?.get?.(name) ?? ctx.headers?.[name];
function credential(ctx) {
  const key = header(ctx, "x-workshop-key");
  if (!/^[a-f0-9]{48}$/.test(key || ""))
    fail("Start a workshop shift first.", 401);
  return hash(key);
}
function origin(ctx) {
  let url;
  try {
    url = new URL(header(ctx, "origin"));
  } catch {
    fail("Use the workshop website.", 403);
  }
  if (
    url.host !== header(ctx, "host") ||
    !["http:", "https:"].includes(url.protocol)
  )
    fail("Use the workshop website.", 403);
}
function active(s) {
  if (!s || s.expiresAt <= Date.now())
    fail("This workshop shift expired. Start a new shift.", 410);
}
async function mutate(id, change) {
  return transaction({}, async () => {
    const row = await Shift.lock(id, { timeout: 5000 });
    const s = unpack(row);
    active(s);
    const result = change(s);
    row.update({ payload: JSON.stringify(s) });
    await row.save();
    return result;
  });
}
export class WorkshopStart extends Resource {
  static path = "/day/16/api/start";
  allowCreate() {
    return true;
  }
  async post() {
    origin(this.getContext());
    return transaction({}, async () => {
      const row = await Admission.lock("shifts", { timeout: 5000 });
      const now = Date.now();
      const q = unpack(row) || { active: [], starts: [] };
      q.active = q.active.filter((at) => at > now);
      q.starts = q.starts.filter((at) => at > now - 86400000);
      if (q.active.length >= 20 || q.starts.length >= 100)
        fail("The workshop is full. Try again after a shift expires.", 429);
      const key = randomBytes(24).toString("hex"),
        s = initial(now);
      q.active.push(s.expiresAt);
      q.starts.push(now);
      row.update({ payload: JSON.stringify(q) });
      await row.save();
      await Shift.put(hash(key), { id: hash(key), payload: JSON.stringify(s) });
      return json({ key, ...snapshot(s) });
    });
  }
}
export class WorkshopIngest extends Resource {
  static path = "/day/16/api/ingest";
  allowCreate() {
    return true;
  }
  async post(body) {
    const ctx = this.getContext();
    origin(ctx);
    const frames = validateFrames((await body).frames);
    const result = await mutate(credential(ctx), (s) =>
      ingest(s, frames, hash),
    );
    // Only acknowledge after the transaction has committed.
    return json(result);
  }
}
export class WorkshopState extends Resource {
  static path = "/day/16/api/state";
  allowRead() {
    return true;
  }
  async get() {
    const s = unpack(await Shift.get(credential(this.getContext())));
    active(s);
    return json(snapshot(s));
  }
}
export class WorkshopControl extends Resource {
  static path = "/day/16/api/control";
  allowCreate() {
    return true;
  }
  async post(body) {
    const ctx = this.getContext();
    origin(ctx);
    const input = await body;
    return json(
      await mutate(credential(ctx), (s) => {
        control(s, input);
        return snapshot(s);
      }),
    );
  }
}
// Background work is independent of dashboard reads. Shared record locks and
// nextAt prevent multiple Harper threads from multiplying the selected capacity.
// Restarting Harper scans saved shifts; no in-memory queue is authoritative.
let working = false;
async function tick() {
  if (working) return;
  working = true;
  try {
    for await (const row of Shift.search({ limit: 20 })) {
      const hint = unpack(row),
        now = Date.now();
      if (
        !hint ||
        hint.expiresAt <= now ||
        hint.paused ||
        !hint.log.length ||
        hint.nextAt > now ||
        hint.restartAt > now
      )
        continue;
      await mutate(row.id, (s) => processBatch(s));
    }
  } catch (error) {
    console.error(
      "Day 16 processing:",
      error.statusCode || "storage unavailable",
    );
  } finally {
    working = false;
  }
}
setInterval(tick, 300).unref();
