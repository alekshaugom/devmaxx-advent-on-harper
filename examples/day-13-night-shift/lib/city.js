import { action, fail } from "./domain.js";
import { bounds } from "./roads.js";
export const CITY_ID = "000000000000000000000013";
export const MAX_VISITORS = 20,
  PRESENCE_MS = 30000,
  OWNER_LEASE_MS = 120000;
export function presenceInput(input) {
  if (
    !input ||
    typeof input !== "object" ||
    Object.keys(input).some((k) => !["cursor", "rider", "mode"].includes(k))
  )
    fail("Invalid presence update.");
  const { cursor = null, rider = null, mode = "browsing" } = input;
  if (
    cursor !== null &&
    (!Array.isArray(cursor) ||
      cursor.length !== 2 ||
      !cursor.every(Number.isFinite) ||
      cursor[0] < bounds[0] - 0.03 ||
      cursor[0] > bounds[2] + 0.03 ||
      cursor[1] < bounds[1] - 0.03 ||
      cursor[1] > bounds[3] + 0.03)
  )
    fail("Cursor is outside the city view.");
  if (rider !== null && (!Number.isSafeInteger(rider) || rider < 1))
    fail("Invalid rider.");
  if (!["browsing", "choosing", "placing", "viewing"].includes(mode))
    fail("Invalid presence mode.");
  return { cursor, rider, mode };
}
export function cityAction(s, input, visitor, now = Date.now()) {
  if (["pause", "speed"].includes(input.action))
    fail("The shared city runs continuously for everyone.", 403);
  const rider = s.people.find((r) => r.id === input.rider);
  if (
    ["accept", "decline"].includes(input.action) &&
    rider?.requestedBy !== visitor.id
  )
    fail(
      "This ride is being handled by another visitor. Choose another rider to help.",
      403,
    );
  const changed = action(s, input, now);
  if (changed) {
    if (input.action === "request") rider.requestedBy = visitor.id;
    if (input.action === "recruit") s.driverCall.requestedBy = visitor.id;
    s.log.unshift({
      at: s.time,
      visitor: visitor.id,
      message: `${visitor.label} ${input.action === "request" ? `requested a ride for ${rider.name}` : input.action === "accept" ? `accepted ${rider.name}’s ride` : input.action === "decline" ? `declined ${rider.name}’s offer` : input.action === "recruit" ? "called in off-shift drivers" : `started a rush: ${s.log[0].message}`}.`,
    });
    s.log = s.log.slice(0, 16);
  }
  return changed;
}
export function releaseAbandoned(s, visitors, now = Date.now()) {
  const live = new Set(
    visitors.filter((v) => now - v.lastSeen < OWNER_LEASE_MS).map((v) => v.id),
  );
  let changed = false;
  for (const r of s.people) {
    if (
      !["offer", "waiting"].includes(r.state) ||
      !r.requestedBy ||
      live.has(r.requestedBy)
    )
      continue;
    const c = s.cars.find((c) => c.id === r.car);
    if (c?.state === "offer" && c.rider === r.id) {
      c.state = "free";
      c.rider = null;
      c.idleUntil = s.time + 5;
    }
    r.state = "ready";
    r.car = null;
    r.requestedBy = null;
    r.destination = null;
    r.declined = [];
    changed = true;
  }
  return changed;
}
