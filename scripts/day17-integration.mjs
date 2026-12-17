import assert from "node:assert/strict";
import { owner } from "../examples/day-17-commonroom/lib/placement.js";
const base = "http://localhost:10426";
const post = async (path) => {
  const r = await fetch(base + path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{}",
  });
  assert.equal(r.status, 200);
  return r.json();
};
assert.match(
  await (await fetch(base + "/day/17/")).text(),
  /day\/20\/presence.js/,
);
assert.equal((await fetch(base + "/ReactionPartition/")).status, 404);
const feed = await post("/day/6/api/state");
const { groups, revision } = await post("/day/17/api/partitions");
assert.equal(revision, feed.revision);
assert.equal(groups.length, 6);
for (const [i, g] of groups.entries())
  for (const [id, v] of Object.entries(g)) {
    assert.equal(owner(id), i);
    assert.ok(Number.isInteger(v) && v > 0);
  }
for (const p of feed.entries)
  assert.equal(groups[owner(p.id)][p.id] ?? 0, p.likes);
console.log(
  "Day 17 matches Day 6 across",
  feed.entries.length,
  "feed entries and six logical shards.",
);
