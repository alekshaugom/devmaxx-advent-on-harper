import { test } from "node:test";
import assert from "node:assert/strict";
import { placement, plans } from "../examples/day-25-blackbox/web/scale.js";
import { hashResidencyKey } from "../node_modules/harper/dist/resources/residencyPolicy.js";
test("Day 25 examples match the installed Harper slot calculation", () => {
  for (const [index, plan] of plans.entries()) {
    const seen = new Set();
    for (let id = 2650; id <= 2653; id++) {
      const f = placement(index, id);
      assert.equal(f.slot, hashResidencyKey(f.key) % 1024);
      assert.equal(f.shard, f.slot % plan.shards);
      seen.add(f.shard);
    }
    assert.equal(seen.size, plan.shards);
  }
});
test("A site outage keeps payment ownership stable, changes load and blocks an uncoordinated retry", () => {
  for (const index of plans.keys()) {
    const [a, b, c, d] = [0, 1, 2, 3].map((step) =>
      placement(index, 2650, step),
    );
    assert.equal(a.total, [3, 12, 192][index]);
    assert.equal(b.available, (a.total * 2) / 3);
    assert.equal(b.perNode, a.perNode * 1.5);
    for (const other of [b, c, d]) {
      assert.equal(other.cluster, a.cluster);
      assert.equal(other.shard, a.shard);
    }
    assert.deepEqual(
      [a.serving, b.serving, c.serving, d.serving],
      [0, 1, null, 0],
    );
  }
});
