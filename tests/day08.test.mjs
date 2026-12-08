import { test } from "node:test";
import assert from "node:assert/strict";
import {
  initial,
  action,
  claim,
  finish,
} from "../examples/day-08-dispatch/lib/domain.js";
test("Day 8 priority, quiet hours and suppression", () => {
  const s = initial(0);
  action(s, { action: "quiet", value: true }, 0);
  action(s, { action: "send", kind: "campaign", eventId: "campaign" }, 0);
  action(s, { action: "send", kind: "urgent", eventId: "urgent" }, 0);
  const r = claim(s, 1, "worker");
  assert.equal(r.batch.length, 1);
  assert.equal(s.jobs.find((j) => j.id === r.batch[0].id).kind, "urgent");
  finish(s, r.batch[0], 2);
  assert.equal(s.inbox.length, 1);
  action(s, { action: "quiet", value: false }, 3);
  action(s, { action: "campaigns", value: false }, 3);
  claim(s, 4, "other");
  assert.equal(s.jobs[0].status, "suppressed");
});
test("Day 8 interruption recovery, stale claims and retry deduplication", () => {
  const s = initial(0);
  const event = { action: "send", kind: "urgent", eventId: "one" };
  action(s, event, 0);
  action(s, { action: "interrupt" }, 0);
  assert.equal(claim(s, 0, "old").batch.length, 0);
  assert.equal(claim(s, 100, "other").batch.length, 0);
  const r = claim(s, 5001, "new");
  assert.equal(r.batch.length, 1);
  assert.equal(finish(s, { id: "one-0", claimId: "old" }, 5002), false);
  finish(s, r.batch[0], 5003);
  action(s, event, 5004);
  assert.equal(s.inbox.length, 1);
  assert.equal(s.jobs.length, 1);
  assert.equal(s.duplicates, 1);
});
test("Day 8 retry backoff and bounded terminal failure", () => {
  const s = initial(0);
  action(s, { action: "send", kind: "urgent", eventId: "retry" }, 0);
  s.failures = 10;
  let now = 0;
  for (let i = 0; i < 4; i++) {
    const r = claim(s, now, "worker" + i);
    assert.equal(r.batch.length, 1);
    finish(s, r.batch[0], now + 1, 0);
    assert.equal(s.jobs[0].attempts, i + 1);
    now = s.jobs[0].nextAt;
  }
  assert.equal(s.jobs[0].status, "failed");
  assert.equal(s.inbox.length, 0);
  assert.equal(claim(s, now + 99999, "later").batch.length, 0);
});
test("Day 8 policy change during in-flight delivery prevents unwanted campaign", () => {
  const s = initial(0);
  action(s, { action: "send", kind: "campaign", eventId: "policy" }, 0);
  const r = claim(s, 0, "one");
  action(s, { action: "quiet", value: true }, 1);
  finish(s, r.batch[0], 2);
  assert.equal(s.inbox.length, 0);
  assert.equal(s.jobs[0].status, "pending");
});
test("Day 8 routine admission preserves urgent space and both lanes progress", () => {
  const s = initial(0);
  for (let i = 0; i < 3; i++)
    action(s, { action: "send", kind: "routine", eventId: `rush-${i}` }, 0);
  assert.equal(s.jobs.length, 108);
  assert.throws(
    () =>
      action(s, { action: "send", kind: "routine", eventId: "overflow" }, 0),
    { statusCode: 429 },
  );
  action(s, { action: "send", kind: "urgent", eventId: "gate" }, 1);
  const r = claim(s, 2, "worker");
  assert.equal(r.batch.length, 5);
  assert.deepEqual(
    r.batch.map((w) => s.jobs.find((j) => j.id === w.id).kind),
    ["urgent", "routine", "routine", "routine", "routine"],
  );
  for (const w of r.batch) finish(s, w, 3);
  assert.equal(s.inbox.length, 5);
  assert.ok(s.jobs.some((j) => j.kind === "routine" && j.status === "pending"));
});
test("Day 8 acknowledgements require the current delivered request and are idempotent", () => {
  const s = initial(0);
  action(s, { action: "send", kind: "urgent", eventId: "gate" }, 1);
  assert.throws(
    () => action(s, { action: "acknowledge", requestId: "gate-0" }, 2),
    { statusCode: 409 },
  );
  const r = claim(s, 3, "w");
  finish(s, r.batch[0], 4);
  action(s, { action: "acknowledge", requestId: "gate-0" }, 5);
  action(s, { action: "acknowledge", requestId: "gate-0" }, 6);
  assert.equal(s.acknowledgedAt, 5);
  action(s, { action: "send", kind: "urgent", eventId: "gate" }, 7);
  assert.equal(s.acknowledgedAt, 5);
  assert.equal(s.inbox.length, 1);
  action(s, { action: "send", kind: "urgent", eventId: "next-gate" }, 8);
  assert.equal(s.acknowledgedAt, null);
  assert.throws(
    () => action(s, { action: "acknowledge", requestId: "gate-0" }, 9),
    { statusCode: 409 },
  );
});

test("Day 8 multiple workers cannot exceed four routine claims and one urgent claim", () => {
  const s = initial(0);
  action(s, { action: "send", kind: "routine", eventId: "rush" }, 0);
  action(s, { action: "send", kind: "urgent", eventId: "gate" }, 0);
  const first = claim(s, 0, "first");
  assert.equal(first.batch.length, 5);
  assert.equal(claim(s, 500, "second").batch.length, 0);
  finish(s, first.batch[1], 600);
  const refill = claim(s, 601, "second");
  assert.equal(refill.batch.length, 1);
  assert.equal(
    s.jobs.filter((j) => j.kind === "routine" && j.status === "processing")
      .length,
    4,
  );
  assert.equal(
    s.jobs.filter((j) => j.kind === "urgent" && j.status === "processing")
      .length,
    1,
  );
});
