import test from "node:test";
import assert from "node:assert/strict";
import {
  advance,
  drop,
  initial,
  origin,
  levels,
  roof,
  cooldown,
  height,
} from "../examples/day-19-chimney-drop/lib/game.js";
import { change, snapshot } from "../examples/day-19-chimney-drop/lib/board.js";
const center = (level, seed, i) => {
  const { x, fall } = roof(level, seed, i);
  return Math.round((x - origin) / levels[level].speed - fall);
};
test("Day 19: all three villages have predictable landings and no time limit", () => {
  for (const level of [0, 1, 2]) {
    let state = initial();
    for (const i of [0, 1, 2, 3, 4, 5, 6]) {
      const target = roof(level, 2, i);
      assert.ok(Math.abs(height(target.fall) - target.y) < 1);
      const event = drop(level, 2, state, center(level, 2, i));
      assert.equal(event.points, 150 * Math.min(5, i + 1));
      state = event.next;
    }
    assert.equal(state.hits, 7);
    assert.equal(state.misses, 0);
    assert.equal(state.best, 7);
  }
});
test("Day 19: each missed roof costs exactly one life and the fifth ends play", () => {
  let state = initial();
  assert.throws(() => drop(0, 4, state, -1));
  for (let i = 0; i < 5; i++) {
    const t = center(0, 4, i) + 680;
    const e = drop(0, 4, state, t);
    assert.equal(e.points, 0);
    assert.equal(e.next.misses, i + 1);
    state = e.next;
    assert.throws(() => drop(0, 4, state, t + cooldown - 1));
  }
  assert.throws(() => drop(0, 4, state, state.last + 5000));
});
test("Day 19: server validates time, isolates runs and deduplicates retries", () => {
  const board = { active: [], bests: [] };
  const start = { action: "start", name: "Fox", level: 0 };
  assert.throws(() => change(board, { ...start, level: 3 }, "a", 0, 1));
  change(board, start, "a", 0, 1);
  const update = {
    action: "update",
    start: 0,
    seq: 0,
    drops: [center(0, 1, 0)],
    elapsed: 1800,
    score: 1000000,
  };
  assert.throws(() => change(board, update, "a", 50));
  assert.throws(() => change(board, update, "b", 2000));
  for (let i = 0; i < 2; i++)
    assert.deepEqual(change(board, update, "a", 2000), { score: 150, seq: 1 });
  assert.deepEqual(Object.keys(snapshot(board, 2000).rows[0]).sort(), [
    "end",
    "id",
    "level",
    "name",
    "score",
    "start",
  ]);
  change(board, { ...update, action: "finish" }, "a", 2200);
  change(board, { ...start, level: 1 }, "a", 3000, 3);
  change(
    board,
    { ...update, start: 3000, drops: [center(1, 3, 0)] },
    "a",
    5000,
  );
  change(board, start, "b", 50000, 4);
  assert.deepEqual(
    board.bests.map((r) => r.level),
    [0, 1],
  );
  assert.equal(board.active.length, 1);
  assert.throws(() => change(board, update, "a", 50000));
});
test("Day 19: the fifth miss banks a score and closes the run", () => {
  const board = { active: [], bests: [] };
  change(board, { action: "start", name: "Snow", level: 0 }, "a", 0, 12);
  const drops = [
    center(0, 12, 0),
    center(0, 12, 1),
    ...[2, 3, 4, 5, 6].map((i) => center(0, 12, i) + 680),
  ];
  const update = { action: "update", start: 0, seq: 0, drops, elapsed: 14000 };
  assert.deepEqual(change(board, update, "a", 14000), { score: 200, seq: 7 });
  assert.equal(board.active.length, 0);
  assert.equal(board.bests[0].score, 200);
  assert.throws(() => change(board, update, "a", 14001), { statusCode: 409 });
});

test("Day 19: skipping and missing the same roof cost the same, with no double charge", () => {
  for (const level of [0, 1, 2]) {
    const first = drop(level, 22, initial(), center(level, 22, 0)).next;
    const target = roof(level, 22, 1);
    const passed =
      Math.ceil((target.x + target.radius - origin) / levels[level].speed) + 1;
    const skipped = advance(level, 22, first, passed);
    assert.equal(skipped.score, 100);
    assert.equal(skipped.misses, 1);
    assert.equal(skipped.streak, 0);
    assert.equal(advance(level, 22, skipped, passed + 50).misses, 1);
    const next = drop(level, 22, skipped, center(level, 22, 2)).next;
    assert.equal(next.score, 250);
    assert.equal(next.misses, 1);
    const idle = advance(level, 22, initial(), 20000);
    assert.equal(idle.score, 0);
    assert.equal(idle.misses, 5);
  }
  const late = drop(0, 22, initial(), center(0, 22, 0) + 350).next;
  assert.equal(advance(0, 22, late, 2500).misses, 1);
});
test("Day 19: the server closes an unattended run without any drops", () => {
  const board = { active: [], bests: [] };
  change(board, { action: "start", name: "Sky", level: 1 }, "a", 0, 7);
  const idle = { action: "update", seq: 0, start: 0, elapsed: 8000, drops: [] };
  assert.throws(() => change(board, idle, "a", 100), { statusCode: 400 });
  change(board, idle, "a", 8000);
  assert.equal(board.active.length, 0);
});
test("Day 19: speed and streak bonuses stack and misses always cost 50", () => {
  const board = { active: [], bests: [] };
  change(board, { action: "start", name: "Sky", level: 0 }, "a", 0, 2);
  const inputs = [100, 200, 300].map((at) => ({ at, direction: 1 }));
  // The first 300 ms cover 360 game ms. At top speed the clock then advances by 1.6.
  const real = (t) => 300 + Math.ceil((t - 360) / 1.6);
  let previous = 0;
  for (let i = 0; i < 5; i++) {
    const at = real(center(0, 2, i));
    inputs.push(at);
    const elapsed = at + 300;
    const update = { action: "update", start: 0, seq: 0, inputs, elapsed };
    const result = change(board, update, "a", elapsed);
    assert.equal(result.score - previous, 240 * (i + 1));
    previous = result.score;
    assert.deepEqual(change(board, update, "a", elapsed), result);
  }
  const elapsed = real(center(0, 2, 5) + 800);
  const result = change(
    board,
    { action: "update", start: 0, seq: 0, inputs, elapsed },
    "a",
    elapsed,
  );
  assert.equal(result.score, previous - 50);
  assert.equal(board.active[0].state.streak, 0);
});
test("Day 19: a midair speed change keeps the release bonus and invalid gears are rejected", () => {
  const board = { active: [], bests: [] };
  change(board, { action: "start", name: "Sky", level: 0 }, "a", 0, 2);
  const update = (inputs) =>
    change(
      board,
      { action: "update", start: 0, seq: 0, inputs, elapsed: 1600 },
      "a",
      1600,
    );
  for (const inputs of [
    [{ at: 0, direction: 2 }],
    [{ at: 50, direction: -1 }],
    [0, 1, 2, 3].map((at) => ({ at, direction: 1 })),
    [{ at: 500, direction: 1 }, 400],
  ]) {
    assert.throws(() => update(inputs), { statusCode: 400 });
  }
  const result = update([
    { at: 0, direction: 1 },
    936,
    { at: 1050, direction: -1 },
  ]);
  assert.equal(result.score, 180);
  assert.equal(board.active[0].clock.gear, 5);
});
