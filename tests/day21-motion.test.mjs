import test from "node:test";
import assert from "node:assert/strict";
import { playback } from "../examples/day-21-north-pole/web/scene.js";
import { step } from "../examples/day-16-workshop/web/model.js";
import {
  start,
  advance,
  command,
} from "../examples/day-21-north-pole/lib/scheduler.js";
test("Day 21 floor fills gaps between polls without duplicating or inventing kits", () => {
  const s = start(1000000);
  command(s, { action: "rush" });
  const replay = playback(step);
  let t = 0;
  const seen = new Set(),
    belts = new Set();
  let old = structuredClone(s.f);
  replay(old, t);
  for (let k = 0; k < 35; k++) {
    advance(s, s.now + 2000);
    const incoming = structuredClone(s.f),
      copy = structuredClone(incoming);
    for (let j = 0; j < 40; j++) {
      t += 50;
      const f = replay(incoming, t);
      const ids = [];
      for (const m of f.machines) {
        if (m.work) seen.add(m.id);
        if (m.work && ["mill", "cut"].includes(m.id)) ids.push(m.work.id);
        for (const item of m.queue) {
          ids.push(item.id);
          if (item.readyAt > f.seconds) belts.add(item.from);
        }
      }
      assert.equal(new Set(ids).size, ids.length);
      assert.ok(ids.every((id) => id > 0 && id <= s.serial));
      assert.ok(f.seconds <= incoming.seconds + 0.001);
    }
    assert.deepEqual(incoming, copy);
    assert.deepEqual(replay(incoming, t), incoming);
  }
  assert.equal(seen.size, 9);
  assert.equal(belts.size, 8);
});
test("Day 21 replay freezes on stalled snapshots and resyncs after returning to the tab", () => {
  const s = start(1e6),
    replay = playback(step);
  advance(s, s.now + 3000);
  const first = structuredClone(s.f);
  replay(first, 0);
  assert.deepEqual(replay(first, 3000), first);
  advance(s, s.now + 24000);
  assert.deepEqual(replay(s.f, 27000), s.f);
});

import {
  deck,
  loc,
  routes,
  travel,
} from "../examples/day-16-workshop/web/isometric.js";
import { view } from "../examples/day-21-north-pole/lib/scheduler.js";

test("Both production lines meet the wrapper at deck height and only discharge slopes", () => {
  for (const [i, path] of routes.entries()) {
    assert.deepEqual(travel(i, 0), [...loc[i], deck]);
    const dest =
      i === 8 ? [15.54, 5, 23] : [...loc[i === 3 || i === 7 ? 8 : i + 1], deck];
    assert.deepEqual(travel(i, 1), dest);
    for (let j = 1; j < path.length; j++) {
      const [x, y, z] = path[j];
      assert.ok(x === path[j - 1][0] || y === path[j - 1][1]);
      if (i !== 8 || j === 1) assert.equal(z, deck);
    }
    let prev = path[0];
    for (let k = 1; k <= 100; k++) {
      const point = travel(i, k / 100);
      assert.ok(Math.hypot(point[0] - prev[0], point[1] - prev[1]) < 0.06);
      prev = point;
    }
  }
  assert.ok(routes[3][1][1] < loc[8][1] && routes[7][1][1] > loc[8][1]);
});

test("Day 16 receives active crew positions without the scheduler queue", () => {
  const s = start(1000000);
  advance(s, s.now + 2000);
  const monitor = view(s, true);
  assert.equal(monitor.jobs, undefined);
  assert.ok(monitor.assignments.length);
  assert.deepEqual(
    monitor.assignments.map((a) => a.id),
    s.jobs.filter((j) => j.owner !== null).map((j) => j.id),
  );
  assert.ok(monitor.assignments.every((a) => monitor.elves[a.owner].hired));
});

import {
  crewTraffic,
  posts,
  loc as positions,
  cargoSlot,
  fleet,
} from "../examples/day-16-workshop/web/isometric.js";
import { jobReport, jobStation } from "../examples/day-16-workshop/web/job.js";
test("Station staff hold their posts across a rush and a break frees just one platform", () => {
  const s = start(1000000);
  s.elves.forEach((e) => (e.hired = true));
  command(s, { action: "rush" });
  const traffic = crewTraffic();
  const initial = traffic(s.elves, s.f, 40);
  assert.equal(new Set(initial.map((a) => a.x + "," + a.y)).size, 8);
  for (let frame = 1; frame <= 1500; frame++) {
    if (frame % 25 === 0) advance(s, 1000000 + frame * 40);
    const crew = traffic(s.elves, s.f, 40);
    for (const a of crew) {
      if (a.onPost) assert.ok(Math.abs(a.x - positions[posts[a.i]][0]) < 0.01);
      for (const b of crew)
        if (a.i < b.i) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 1);
    }
  }
  assert.ok(traffic(s.elves, s.f, 40).every((a) => a.onPost));
  s.elves[4].mode = "break";
  for (let i = 0; i < 150; i++) traffic(s.elves, s.f, 40);
  assert.ok(
    traffic(s.elves, s.f, 40).every((a) =>
      a.i === 4 ? !a.onPost && a.z === 0 : a.onPost,
    ),
  );
});
test("Two layers of six parcels leave together before the next sleigh loads", () => {
  const slots = Array.from({ length: 12 }, (_, i) => cargoSlot(i));
  assert.equal(new Set(slots.map((p) => p.join())).size, 12);
  for (let axis = 0; axis < 3; axis++)
    assert.equal(new Set(slots.map((p) => p[axis])).size, [2, 3, 2][axis]);
  const dock = fleet();
  assert.equal(dock(10, 0).loaded, 10);
  const phases = new Set();
  let state;
  for (let i = 0; i < 140; i++) {
    state = dock(15, 50);
    phases.add(state.phase);
    if (state.phase === "departing") assert.equal(state.loaded, 12);
  }
  assert.deepEqual(
    [...phases],
    ["loading", "docked", "full", "departing", "arriving"],
  );
  assert.equal(state.loaded, 3);
  assert.equal(state.trip, 2);
  assert.equal(dock(5, 100).loaded, 5);
});
test("A delayed toy keeps its identity and claim history through a freeze and dispatch", () => {
  const s = start(1000000);
  advance(s, s.now + 25000);
  const order = command(s, {
    action: "order",
    line: "bear",
    delay: 10,
    count: 1,
  });
  const j = s.jobs.find((x) => x.order === order);
  assert.equal(jobReport(s, j)[0], 0);
  advance(s, s.now + 10000);
  assert.equal(jobStation(s.f, j), 0);
  command(s, { action: "freeze", elf: j.owner });
  assert.match(jobReport(s, j)[1], /stopped checking/);
  advance(s, s.now + 8000);
  assert.equal(j.owner, null);
  assert.ok(j.claims[0].expired);
  advance(s, s.now + 12000);
  const done = s.done.find((x) => x.id === j.id);
  assert.equal(jobReport(s, done)[0], 4);
  assert.equal(done.claims.length, 2);
  assert.equal(s.done.filter((x) => x.id === j.id).length, 1);
});

test("Both workshop panels receive the same readings and checkpoint", () => {
  const s = start(1000000);
  advance(s, s.now + 3000);
  const joint = view(s),
    live = view(s, true);
  assert.equal(joint.now, live.now);
  assert.deepEqual(joint.telemetry.raw, live.raw);
  assert.equal(joint.telemetry.checkpoint, live.checkpoint);
  assert.equal(joint.telemetry.raw.at(-1).readings.length, 9);
});

import { flightOffset } from "../examples/day-16-workshop/web/isometric.js";
test("The full sleigh pushes left and the new sleigh drops in from the right", () => {
  const leave = flightOffset("departing", 1),
    arrive = flightOffset("arriving", 0);
  assert.ok(leave[0] < -1000 && leave[1] < 0);
  assert.ok(arrive[0] > 0 && arrive[1] < -400);
  for (const [phase, p] of [
    ["arriving", 1],
    ["departing", 0],
  ])
    assert.equal(Math.hypot(...flightOffset(phase, p)), 0);
});
