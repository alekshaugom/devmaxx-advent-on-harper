import assert from "node:assert/strict";
const base = process.env.BASE_URL || "http://localhost:10426";
if (!/^http:\/\/(localhost|127\.0\.0\.1):10426$/.test(base))
  throw Error(
    "Day 16 verification only targets this repository’s local instance.",
  );
let key;
async function call(path, body, expected = 200, credential = key) {
  const r = await fetch(base + "/day/16/api/" + path, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      Origin: base,
      "Content-Type": "application/json",
      ...(credential ? { "X-Workshop-Key": credential } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  assert.equal(r.status, expected, await r.clone().text());
  return r.json();
}
const page = await fetch(base + "/day/16/");
assert.equal(page.status, 200);
const html=await page.text();
if(html.includes('id="floor"')){
  assert.match(html,/id="monitor"/);
  assert.match(await (await fetch(base+"/day/16/sandbox/")).text(),/Small toys/);
} else assert.match(html,/Small toys/);
const started = await call("start", {});
key = started.key;
await call("state", undefined, 401, "");
await call("control", { action: "pause", value: true });
const ids = [
  "cut",
  "stitch",
  "stuff",
  "bearbox",
  "mill",
  "shape",
  "assemble",
  "toybox",
  "wrap",
];
const now = Date.now();
const frame = (seq, t = 30) => ({
  seq,
  at: now - 5000 + seq * 1000,
  readings: ids.map((id) => ({
    id,
    temperature: t,
    queue: 2,
    speed: 100,
    produced: seq,
    rejects: 0,
    power: 2,
  })),
});
const frames = [frame(1), frame(2, 60)];
await call("ingest", { frames });
await call("ingest", { frames });
await call("ingest", { frames: [frame(1, 99)] }, 409);
let s = await call("state");
assert.equal(s.accepted, 2);
assert.equal(s.stored, 0);
assert.equal(s.pending, 2);
await call("control", { action: "crash" });
await call("control", { action: "pause", value: false });
async function until(check) {
  for (let i = 0; i < 40; i++) {
    const s = await call("state");
    if (check(s)) return s;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw Error("Timed out waiting for worker");
}
s = await until((s) => s.stored === 2 && s.checkpoint === 0);
assert.equal(s.accounted, true);
s = await until((s) => s.pending === 0);
assert.equal(s.replayed, 2);
assert.equal(s.checkpoint, 2);
assert.equal(s.stored, 2);
assert.equal(s.retried, 2);
assert.equal(s.accounted, true);
const stat = s.rollups
  .filter((r) => r.resolution === "hour")
  .flatMap((r) => [r.machines.cut.temperature]);
assert.equal(
  stat.reduce((a, s) => a + s.count, 0),
  2,
);
assert.equal(
  stat.reduce((a, s) => a + s.sum, 0),
  90,
);
const bad = frame(3);
bad.readings[0].toy_id = "unbounded";
await call("ingest", { frames: [bad] }, 400);
for (const p of ["/WorkshopShift/", "/WorkshopAdmission/"])
  assert.notEqual((await fetch(base + p)).status, 200);
console.log(
  "Day 16 integration passed: private routes, persisted backlog, conflicting retries, background recovery, safe replay, rollups and fixed labels.",
);
