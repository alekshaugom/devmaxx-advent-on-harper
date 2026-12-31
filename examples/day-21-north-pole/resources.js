import { Resource, databases, transaction, server } from "harper";
import { encodeShift, decodeShift } from "./lib/snapshot.js";
import { start, command, advance, view } from "./lib/scheduler.js";
import { fail } from "./lib/shared.js";
const Shift = databases.advent_day21.NorthPoleShift;
const local = server.hostname === "advent-local";
const home =
  local ||
  server.hostname === "1ir-us-central1-a-1.2026.devmaxx-advent.harperfabric.com"
    ? "central"
    : server.hostname ===
        "4hw-us-west4-a-1.2026.devmaxx-advent.harperfabric.com"
      ? "west"
      : null;
// Keep the original Central record so already scheduled orders survive the split.
const key = (region) => (region === "west" ? "floor-west" : "floor");
function workshopFor(resource) {
  const requested = resource.getContext?.()?.headers?.get?.("x-workshop");
  if (requested && !["central", "west"].includes(requested))
    fail("Unknown workshop.", 400);
  if (!home || (!local && requested && requested !== home))
    fail("Workshop unavailable.", 503);
  return requested || home;
}
const decode = (row) => decodeShift(row?.payload);
const json = (data) => ({ data, headers: { "Cache-Control": "no-store" } });
function running(s, now) {
  return (
    s &&
    (s.awake > now ||
      s.jobs.some((j) => j.due <= now) ||
      (s.rush && !s.rush.end))
  );
}
async function update(region, input, visit = false) {
  return transaction({}, async () => {
    // One node owns each key. Serialize commands with its scheduler tick.
    const row = await Shift.lock(key(region), { timeout: 5000, scope: "node" });
    const now = Date.now();
    const s = decode(row) || start(now);
    const before = s.now,
      wasStaffed = s.fullCrew;
    advance(s, now);
    let save = before !== s.now || !row.payload || !wasStaffed;
    if (visit && s.awake < now + 90000) {
      if (s.awake < now && s.nextRush < now) s.nextRush = now + 120000;
      s.awake = now + 150000;
      save = true;
    }
    const order = input ? command(s, input) : undefined;
    if (input || save) {
      row.update({ payload: encodeShift(s) });
      await row.save();
    }
    return { s, order };
  });
}
async function read(region, monitor) {
  let s = decode(await Shift.get(key(region)));
  if (!s || !s.fullCrew || s.awake < Date.now() + 90000)
    s = (await update(region, null, true)).s;
  return json({ ...view(s, monitor), region });
}
export class PoleState extends Resource {
  static path = "/day/21/api/state";
  allowRead() {
    return true;
  }
  get() {
    return read(workshopFor(this), false);
  }
}
export class PoleTelemetry extends Resource {
  static path = "/day/16/api/factory";
  allowRead() {
    return true;
  }
  get() {
    return read(workshopFor(this), true);
  }
}
export class PoleCommand extends Resource {
  static path = "/day/21/api/command";
  allowCreate() {
    return true;
  }
  async post(body) {
    const input = await body;
    if (!input?.action) fail("Choose a workshop action.");
    const region = workshopFor(this);
    const { s, order } = await update(region, input, true);
    return json({ ...view(s), order, region });
  }
}
const busy = new Set();
async function tick(region) {
  if (busy.has(region)) return;
  busy.add(region);
  try {
    const s = decode(await Shift.get(key(region))),
      now = Date.now();
    if (running(s, now) && s.now + 1000 <= now) await update(region);
  } catch (error) {
    console.error(
      "Workshop scheduler",
      error.statusCode || "storage unavailable",
    );
  } finally {
    busy.delete(region);
  }
}
// The first application worker on each server runs only its own clock.
if (home && server.workerIndex === 0) {
  for (const region of local ? ["central", "west"] : [home])
    setInterval(() => tick(region), 1000).unref();
}
