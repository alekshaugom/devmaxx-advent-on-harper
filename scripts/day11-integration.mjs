import assert from "node:assert/strict";
import { unpack } from "../examples/day-11-snowflake-factory/lib/generator.js";
const base = process.env.TEST_BASE_URL || "http://localhost:10426";
const req = (path, options = {}) =>
  fetch(base + path, { ...options, signal: AbortSignal.timeout(15000) });
const generate = (body) =>
  req("/day/11/api/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
for (const file of [
  "",
  "app.js",
  "crystal.js",
  "snowfall.js",
  "generator.js",
  "frame.css",
  "style.css",
  "code.json",
]) {
  const r = await req(`/day/11/${file}`);
  assert.equal(r.status, 200, file);
  await r.arrayBuffer();
}
const before = await (await req("/day/11/api/recent")).json();
assert.ok(before.ids.length <= 36);
for (const body of [
  { worker: 0, count: 4096 },
  { worker: "all", count: -1 },
  { worker: 100, count: 1 },
  { worker: 0, count: 1, clock: 0 },
])
  assert.equal((await generate(body)).status, 400);
const responses = await Promise.all(
  Array.from({ length: 9 }, (_, i) => generate({ worker: i % 3, count: 128 })),
);
const ids = [];
for (const response of responses) {
  assert.equal(response.status, 200, await response.clone().text());
  assert.equal(response.headers.get("cache-control"), "no-store");
  const data = await response.json();
  assert.equal(data.total, 128);
  assert.equal(data.duplicates, 0);
  assert.ok(data.generationMs >= 0);
  assert.ok(data.persistenceMs >= 0);
  for (const b of data.batches) {
    assert.equal(b.ids.length, 128);
    for (const [i, id] of b.ids.entries()) {
      const p = unpack(id);
      assert.equal(p.worker, b.worker);
      assert.equal(p.sequence, i);
      assert.equal(p.timestamp, b.timestamp);
      ids.push(id);
    }
  }
}
assert.equal(new Set(ids).size, 1152);
const all = await generate({ worker: "all", count: 128 });
assert.equal(all.status, 200);
const batch = await all.json();
assert.equal(batch.total, 384);
assert.equal(new Set(batch.batches.flatMap((b) => b.ids)).size, 384);
const recent = await (await req("/day/11/api/recent")).json();
assert.equal(recent.ids.length, 36);
assert.ok(
  recent.ids.every((id) => batch.batches.some((b) => b.ids.includes(id))),
);
for (const path of [
  "/SnowflakeClock/",
  "/day/11/SnowflakeClock/",
  "/advent_day11/SnowflakeClock/",
])
  assert.ok([401, 403, 404].includes((await req(path)).status));
assert.equal(
  (await req("/day/11/api/generate", { method: "DELETE" })).status,
  405,
);
console.log(
  "PASS: Day 11 assets, private tables, bounded input, 1,152 concurrent unique IDs, decoded fields, three-worker blizzard, bounded persistent specimens, and timing separation.",
);
