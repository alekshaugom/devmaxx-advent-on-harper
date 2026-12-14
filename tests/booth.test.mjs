import test from "node:test";
import assert from "node:assert/strict";
import {
  fresh,
  reserve,
  publish,
  prune,
  view,
  chargeDelivery,
  LIMITS,
  HOUR,
} from "../examples/day-12-premiere/lib/booth-domain.js";
const base = Date.UTC(2026, 11, 14, 10);
function add(s, owner, id, now = base) {
  reserve(s, owner, id, now);
  return publish(s, owner, id, 500000, now + 1000);
}
test("Booth claims seats on successful publication, not preview/reservation; 20 people can each make three clips", () => {
  const s = fresh();
  reserve(s, "a", "a", base);
  assert.equal(s.seats.length, 0);
  assert.throws(() => reserve(s, "b", "b", base), { statusCode: 429 });
  publish(s, "a", "a", 500000, base + 1000);
  for (let i = 1; i < 20; i++) add(s, "owner" + i, "clip" + i);
  assert.equal(s.seats.length, 20);
  assert.throws(() => reserve(s, "new", "new", base + 2000), {
    statusCode: 429,
  });
  add(s, "a", "a2", base + 3000);
  add(s, "a", "a3", base + 4000);
  assert.throws(() => reserve(s, "a", "a4", base + 5000), { statusCode: 429 });
  s.clips = s.clips.filter((c) => c.id !== "a2");
  const seatEnd = s.seats.find((x) => x.owner === "a").expiresAt;
  assert.equal(view(s, "a", base + 5000).slotsRemaining, 1);
  add(s, "a", "replacement", base + 6000);
  assert.equal(view(s, "a", base + 8000).slotsRemaining, 0);
  assert.equal(s.seats.find((x) => x.owner === "a").expiresAt, seatEnd);
});
test("A late clip survives its seat for a full 48 hours; reopening seats does not delete films", () => {
  const s = fresh();
  add(s, "a", "first");
  const late = add(s, "a", "late", base + 23 * HOUR);
  prune(s, base + 25 * HOUR);
  assert.equal(s.seats.length, 0);
  assert.equal(s.clips.length, 2);
  assert.equal(view(s, "a", base + 25 * HOUR).clips.length, 2);
  const expired = prune(s, base + 49 * HOUR);
  assert.deepEqual(
    expired.map((c) => c.id),
    ["first"],
  );
  assert.equal(s.clips[0].expiresAt, late.createdAt + 48 * HOUR);
  assert.equal(prune(s, late.expiresAt).length, 1);
});
test("Seat expiry during encoding refuses publication and crashed jobs release their lease", () => {
  const s = fresh();
  add(s, "a", "one");
  reserve(s, "a", "two", base + 24 * HOUR);
  assert.throws(() => publish(s, "a", "two", 500000, base + 24 * HOUR + 2000), {
    statusCode: 409,
  });
  prune(s, base + 25 * HOUR);
  reserve(s, "b", "three", base + 25 * HOUR);
  assert.equal(s.job.owner, "b");
});
test("Playback budget is bounded and resets on the next UTC day; source and output caps are distinct", () => {
  const s = fresh();
  chargeDelivery(s, LIMITS.deliveryBytes, base);
  assert.throws(() => chargeDelivery(s, 1, base), { statusCode: 429 });
  chargeDelivery(s, 500, base + 24 * HOUR);
  assert.equal(s.delivered, 500);
  reserve(s, "a", "a", base + 24 * HOUR);
  assert.throws(
    () => publish(s, "a", "a", LIMITS.outputBytes + 1, base + 24 * HOUR + 1),
    { statusCode: 413 },
  );
  assert.equal(s.seats.length, 0);
});

test("Curated prompt IDs remain unique and unknown client prompts are not accepted", async () => {
  const { PROMPTS, findPrompt } =
    await import("../examples/day-12-premiere/lib/booth-prompts.js");
  assert.equal(new Set(PROMPTS.map((p) => p.id)).size, PROMPTS.length);
  assert.ok(PROMPTS.length >= 10);
  assert.equal(findPrompt("<script>"), undefined);
  assert.equal(findPrompt("duck-sized").category, "Would you rather");
});

test("Old lifetime usage counters do not block a seat with room for a replacement", () => {
  const s = fresh();
  add(s, "a", "first");
  s.seats[0].used = 99;
  assert.equal(view(s, "a", base + 2000).seat.remaining, 2);
  add(s, "a", "second", base + 3000);
  assert.equal(view(s, "a", base + 4000).seat.used, 2);
});

test("Full booth visitors get the earliest opening while seated visitors keep access", async () => {
  const { boothAvailability } =
    await import("../examples/day-12-premiere/web/booth/availability.js");
  const s = fresh();
  for (let i = 0; i < 20; i++)
    add(s, "visitor" + i, "clip" + i, base + i * 10000);
  const newcomer = view(s, "new", base + 300000);
  assert.equal(boothAvailability(newcomer), "waiting");
  assert.equal(newcomer.nextSeatAt, base + 1000 + 24 * HOUR);
  assert.equal(boothAvailability(view(s, "visitor1", base + 300000)), "open");
  prune(s, newcomer.nextSeatAt);
  assert.equal(boothAvailability(view(s, "new", newcomer.nextSeatAt)), "open");
  assert.equal(view(s, "new", newcomer.nextSeatAt).seats, 19);
});
test("A full clip shelf has its own clear state and countdowns reach zero on the deadline", async () => {
  const { boothAvailability, countdownText } =
    await import("../examples/day-12-premiere/web/booth/availability.js");
  assert.equal(
    boothAvailability({ seat: {}, seats: 20, capacity: 20, slotsRemaining: 0 }),
    "clips-full",
  );
  assert.equal(countdownText(base + 48 * HOUR, base), "48h 00m 00s left");
  assert.equal(
    countdownText(base + 48 * HOUR, base + 1000),
    "47h 59m 59s left",
  );
  assert.equal(countdownText(base, base), "Expired");
});
