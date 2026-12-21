import { Resource, databases, transaction, server } from "harper";
import { start, command, advance, view } from "./lib/scheduler.js";
import { fail } from "./lib/shared.js";
const Shift = databases.advent_day21.NorthPoleShift;
const primary = [
  "advent-local",
  "1ir-us-central1-a-1.2026.devmaxx-advent.harperfabric.com",
].includes(server.hostname);
const decode = (row) => (row?.payload ? JSON.parse(row.payload) : null);
const json = (data) => ({ data, headers: { "Cache-Control": "no-store" } });
function running(s, now) {
  return (
    s &&
    (s.awake > now ||
      s.jobs.some((j) => j.due <= now) ||
      (s.rush && !s.rush.end))
  );
}
async function update(input, visit = false) {
  if (!primary) fail("Workshop coordinator unavailable.", 503);
  return transaction({}, async () => {
    // Central owns all writes, including commands forwarded from West. Serialize across its workers.
    const row = await Shift.lock("floor", { timeout: 5000, scope: "node" });
    const now = Date.now();
    const s = decode(row) || start(now);
    const before = s.now, wasStaffed = s.fullCrew;
    advance(s, now);
    let save = before !== s.now || !row.payload || !wasStaffed;
    if (visit && s.awake < now + 90000) {
      if (s.awake < now && s.nextRush < now) s.nextRush = now + 120000;
      s.awake = now + 150000;
      save = true;
    }
    const order = input ? command(s, input) : undefined;
    if (input || save) {
      row.update({ payload: JSON.stringify(s) });
      await row.save();
    }
    return { s, order };
  });
}
async function read(monitor) {
  if (!primary) fail("Workshop coordinator unavailable.", 503);
  let s = decode(await Shift.get("floor"));
  if (!s || !s.fullCrew || s.awake < Date.now() + 90000) s = (await update(null, true)).s;
  return json(view(s, monitor));
}
export class PoleState extends Resource {
  static path = "/day/21/api/state";
  allowRead() {
    return true;
  }
  get() {
    return read(false);
  }
}
export class PoleTelemetry extends Resource {
  static path = "/day/16/api/factory";
  allowRead() {
    return true;
  }
  get() {
    return read(true);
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
    const { s, order } = await update(input, true);
    return json({ ...view(s), order });
  }
}
let busy = false;
async function tick() {
  if (busy || !primary) return;
  busy = true;
  try {
    const s = decode(await Shift.get("floor")),
      now = Date.now();
    if (running(s, now) && s.now + 1000 <= now) await update();
  } catch (error) {
    console.error(
      "Workshop scheduler",
      error.statusCode || "storage unavailable",
    );
  } finally {
    busy = false;
  }
}
if (primary) setInterval(tick, 1000).unref();
