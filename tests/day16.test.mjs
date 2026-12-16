import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  initial,
  ingest,
  processBatch,
  snapshot,
  validateFrames,
  control,
  IDS,
  LIMITS,
} from "../examples/day-16-workshop/lib/pipeline.js";
import {
  factory,
  step,
  readings,
} from "../examples/day-16-workshop/web/model.js";
const hash = (s) => createHash("sha256").update(s).digest("hex");
const frame = (seq, at, temperature = 30) => ({
  seq,
  at,
  readings: IDS.map((id) => ({
    id,
    temperature,
    queue: 0,
    speed: 100,
    produced: seq,
    rejects: 0,
    power: 2,
  })),
});
test("Day 16 persists pending data through a modeled downstream pause and drains with headroom", () => {
  const s = initial(0);
  control(s, { action: "pause", value: true }, 0);
  ingest(s, [frame(1, 1000), frame(2, 2000)], hash, 3000);
  assert.equal(processBatch(s, 4000), false);
  const recovered = JSON.parse(JSON.stringify(s));
  control(recovered, { action: "pause", value: false }, 5000);
  processBatch(recovered, 6000);
  assert.equal(recovered.stored, 2);
  assert.equal(recovered.checkpoint, 2);
  assert.equal(snapshot(recovered, 6000).accounted, true);
});
test("Day 16 replay after save before checkpoint does not double aggregates, including after serialization", () => {
  const s = initial(0);
  ingest(s, [frame(1, 1000, 20), frame(2, 2000, 40)], hash, 3000);
  control(s, { action: "crash" }, 3000);
  processBatch(s, 4000);
  assert.equal(s.stored, 2);
  assert.equal(s.checkpoint, 0);
  assert.equal(s.log.length, 2);
  assert.equal(snapshot(s, 4000).accounted, true);
  const recovered = JSON.parse(JSON.stringify(s));
  assert.equal(processBatch(recovered, 5000), false);
  processBatch(recovered, 10001);
  assert.equal(recovered.replayed, 2);
  assert.equal(recovered.checkpoint, 2);
  assert.equal(recovered.rollups["minute:0"].machines.cut.temperature.count, 2);
  assert.equal(recovered.rollups["minute:0"].machines.cut.temperature.sum, 60);
});
test("Day 16 immutable retry receipts reject conflicting data and accept exact retries", () => {
  const s = initial(0),
    f = frame(1, 1000);
  ingest(s, [f], hash, 2000);
  ingest(s, [f], hash, 2001);
  assert.equal(s.accepted, 1);
  assert.equal(s.retried, 1);
  assert.throws(() => ingest(s, [frame(1, 1000, 99)], hash, 3000), {
    statusCode: 409,
  });
});
test("Day 16 late arrivals amend original buckets and weighted rollups preserve averages", () => {
  const s = initial(0);
  ingest(s, [frame(1, 61000, 100)], hash, 62000);
  processBatch(s, 63000);
  ingest(s, [frame(2, 1000, 10), frame(3, 2000, 10)], hash, 64000);
  processBatch(s, 65000);
  const h = s.rollups["hour:0"].machines.cut.temperature;
  assert.equal(h.sum / h.count, 40);
  assert.equal(h.min, 10);
  assert.equal(h.max, 100);
  assert.equal(s.rollups["minute:0"].machines.cut.temperature.count, 2);
  assert.equal(s.raw.at(-1).at, 61000);
});
test("Day 16 fixed labels, finite values, body bounds and queue backpressure", () => {
  const f = frame(1, Date.now());
  assert.equal(validateFrames([f]).length, 1);
  f.readings[0].toy_id = "oops";
  assert.throws(() => validateFrames([f]));
  delete f.readings[0].toy_id;
  f.readings[0].power = Infinity;
  assert.throws(() => validateFrames([f]));
  const s = initial(0);
  s.log = Array.from({ length: LIMITS.pending }, (_, i) => frame(i + 1, 1000));
  assert.throws(() => ingest(s, [frame(999, 1000)], hash, 2000), {
    statusCode: 429,
  });
  assert.equal(s.accepted, 0);
});
test("Day 16 factory conserves kits across both lines, queues, rejects and gifts", () => {
  const f = factory();
  for (const m of f.machines) m.cooling = true;
  for (let i = 0; i < 6000; i++) step(f, 0.1);
  for (const start of [0, 4])
    for (let i = start + 1; i < start + 4; i++)
      assert.equal(
        f.machines[i - 1].made,
        f.machines[i].made + f.machines[i].rejects + f.machines[i].queue.length,
      );
  assert.equal(
    f.machines[3].made + f.machines[7].made,
    f.machines[8].made + f.machines[8].rejects + f.machines[8].queue.length,
  );
  assert.equal(f.gifts.bear + f.gifts.wood, f.machines[8].made);
  assert.ok(f.gifts.bear > 60 && f.gifts.wood > 40);
  assert.ok(f.machines.every((m) => m.queue.length <= 24));
  assert.equal(readings(f).length, 9);
});
test("Day 16 bottleneck blocks then jams an overdriven upstream machine; repair restores it", () => {
  const f = factory();
  f.machines[0].speed = 200;
  f.machines[0].cooling = true;
  f.machines[1].paused = true;
  for (let i = 0; i < 600; i++) step(f, 0.1);
  assert.equal(f.machines[1].queue.length, 24);
  assert.equal(f.machines[0].jammed, true);
  f.machines[0].repair = 5;
  f.machines[0].speed = 100;
  f.machines[1].paused = false;
  for (let i = 0; i < 60; i++) step(f, 0.1);
  assert.equal(f.machines[0].jammed, false);
});

test('Day 16 physical workpieces retain identity, travel before processing, and freeze at zero speed', () => {
  const f = factory();
  f.machines[0].cooling = true;
  f.machines[1].speed = 0;
  for (let i=0;i<40;i++) step(f,.1);
  const stitch = f.machines[1], item = stitch.queue[0];
  assert.ok(item && item.id && item.from === 0);
  assert.equal(stitch.work, null);
  // Even with a fast receiving machine, the piece cannot teleport off the belt.
  const fresh = factory();
  for (let i=0;i<30;i++) step(fresh,.1);
  const transit = fresh.machines[1].queue[0];
  assert.ok(transit.readyAt > fresh.seconds);
  assert.equal(fresh.machines[1].work, null);
  stitch.speed = 100;
  for(let i=0;i<20;i++)step(f,.1);
  assert.equal(stitch.work.id,item.id);
  const progress = stitch.progress;
  stitch.speed=0;
  for(let i=0;i<10;i++)step(f,.1);
  assert.equal(stitch.progress,progress);
  assert.equal(stitch.work.id,item.id);
  stitch.speed=100; f.machines[2].speed=0;
  for(let i=0;i<25;i++)step(f,.1);
  assert.equal(f.machines[2].queue[0].id,item.id);
  assert.equal(stitch.made,1);
});

test('Day 16 reloading mid-cycle retains work ownership and never duplicates the kit', () => {
  const f=factory();for(const m of f.machines)m.cooling=true;
  for(let i=0;i<70;i++)step(f,.1);
  const resumed=JSON.parse(JSON.stringify(f));
  for(let i=0;i<500;i++){step(f,.1);step(resumed,.1);}
  assert.deepEqual(readings(resumed),readings(f));
  assert.deepEqual(resumed.gifts,f.gifts);
  const ids=resumed.machines.flatMap(m=>m.queue.map(q=>q.id));
  assert.equal(new Set(ids).size,ids.length);
});
