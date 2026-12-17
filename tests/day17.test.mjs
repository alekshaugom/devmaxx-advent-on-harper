import test from "node:test";
import assert from "node:assert/strict";
import {
  owner,
  hash,
  atSlot,
  plan,
  project,
  workload,
} from "../examples/day-17-commonroom/lib/placement.js";
test("Day 17 projects likes onto one owner and removes missing edges", () => {
  const edge = { kind: "like", target: "story-1" };
  const groups = project([edge, edge, { kind: "follow", target: "story-1" }]);
  assert.equal(groups[owner(edge.target)][edge.target], 2);
  assert.deepEqual(
    groups.flatMap((g) => Object.values(g)),
    [2],
  );
  assert.deepEqual(
    project([]).flatMap((g) => Object.keys(g)),
    [],
  );
});
test("Day 17 consistent ring moves only the keys won by the seventh shard", () => {
  let moved = 0,
    mod = 0;
  for (let i = 0; i < 10000; i++) {
    const id = "story-" + i;
    if (owner(id) !== owner(id, 7)) {
      assert.equal(owner(id, 7), 6);
      moved++;
    }
    if (owner(id, 6, "modulo") !== owner(id, 7, "modulo")) mod++;
  }
  assert.ok(moved > 1200 && moved < 1600 && mod > 8200);
});
test("Day 17 hot key conserves writes, adds read fan-out and needs seven shards", () => {
  for (const n of [6, 7])
    for (const split of [true, false]) {
      const { rates, reads, slow } = workload("story", n, split);
      assert.equal(
        rates.reduce((a, b) => a + b),
        43600,
      );
      assert.equal(reads, split ? n : 1);
      assert.equal(Math.max(...rates) <= 8000, split && n === 7);
      assert.ok(slow < 2);
    }
});
test("Day 17 diagram assigns equal slices and only six change on expansion", () => {
  for (const n of [6, 7]) {
    const counts = Array(n).fill(0);
    for (let i = 0; i < 42; i++) counts[atSlot(i, n)]++;
    assert.deepEqual(counts, Array(n).fill(42 / n));
  }
  const sample = Array.from({ length: 1000 }, (_, i) => [
    "post-" + i,
    1 + (i % 4),
  ]);
  for (const method of ["ring", "modulo"]) {
    const layout = plan(sample, method);
    assert.equal(layout.changes.length, method === "ring" ? 6 : 36);
    assert.equal(layout.total, 2500);
    let moved = 0;
    for (const [id, count] of sample) {
      const expected = (n) => (method === "ring" ? owner(id, n) : hash(id) % n);
      if (expected(6) !== expected(7)) moved += count;
    }
    assert.equal(layout.moving, moved);
  }
});
test("Viral counters land on the displayed spots and account for every extra like", () => {
  const seen = new Set();
  for (let i = 0; i < 1000; i++) {
    const key = "story-" + i;
    const home = hash(key) % 42;
    if (seen.has(home)) continue;
    seen.add(home);
    for (const [n, split, burst, peak, size] of [
      [6, false, false, 5600, 0],
      [6, false, true, 15600, 1],
      [6, true, true, 8100, 8],
      [7, true, true, 7300, 8],
    ]) {
      const { rates, base, counters } = workload(key, n, split, burst);
      assert.equal(Math.max(...rates), peak);
      assert.equal(counters.length, size);
      assert.equal(new Set(counters.map((c) => c.slot)).size, size);
      if (burst) assert.equal(counters[0].slot, home);
      const expected = Array(n).fill(base);
      for (const c of counters) {
        assert.equal(c.rate, split ? 1250 : 10000);
        expected[atSlot(c.slot, n)] += c.rate;
      }
      assert.deepEqual(rates, expected);
    }
  }
  assert.equal(seen.size, 42);
});
