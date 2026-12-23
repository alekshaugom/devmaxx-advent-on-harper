import assert from "node:assert/strict";
import { load } from "cheerio";
import { createHash } from "node:crypto";
import { WebSocket } from "ws";
import { setTimeout as delay } from "node:timers/promises";
const base = process.env.TEST_BASE_URL || "http://localhost:10426";
const sockets = [0, 1].map(
  () =>
    new WebSocket(base.replace(/^http/, "ws") + "/day/19/api/live", {
      headers: { Origin: new URL(base).origin },
    }),
);
const latest = [];
sockets.forEach((s, i) =>
  s.on("message", (data) => (latest[i] = JSON.parse(data))),
);
async function until(check) {
  for (let i = 0; i < 120; i++) {
    if (sockets.every((_, j) => latest[j] && check(latest[j]))) return;
    await delay(50);
  }
  throw Error("Day 19 live standings timed out");
}
const key = createHash("sha256")
  .update("day19-local-integration")
  .digest("hex")
  .slice(0, 48);
async function play(body) {
  const r = await fetch(base + "/day/19/api/play", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ key, ...body }),
  });
  assert.ok(r.ok, await r.clone().text());
  return r.json();
}
try {
  await until(() => true);
  const $ = load(await (await fetch(base + "/day/19/")).text());
  const preview = new URL($('meta[property="og:image"]').attr("content"));
  assert.equal(
    preview.href,
    "https://2026.devmaxx-advent.harperfabric.com/day/19/assets/social-preview-v2.jpg",
  );
  assert.equal($('meta[name="twitter:image"]').attr("content"), preview.href);
  assert.equal(
    $('meta[name="twitter:card"]').attr("content"),
    "summary_large_image",
  );
  const image = await fetch(base + preview.pathname);
  assert.equal(image.status, 200);
  assert.match(image.headers.get("content-type"), /^image\/jpeg/);
  const jpeg = Buffer.from(await image.arrayBuffer());
  assert.ok(jpeg.length < 200_000);
  assert.equal(jpeg.readUInt16BE(0), 0xffd8);
  // Walk JPEG segments to the baseline or progressive start-of-frame marker.
  let offset = 2;
  while (![0xffc0, 0xffc2].includes(jpeg.readUInt16BE(offset))) {
    assert.equal(jpeg[offset], 0xff);
    offset += 2 + jpeg.readUInt16BE(offset + 2);
  }
  assert.equal(jpeg.readUInt16BE(offset + 7), Number($('meta[property="og:image:width"]').attr("content")));
  assert.equal(jpeg.readUInt16BE(offset + 5), Number($('meta[property="og:image:height"]').attr("content")));
  const code = await (await fetch(base + "/day/19/code.json")).json();
  assert.equal(code.day, 19);
  assert.ok(code.sections.some((s) => s.code.includes("Board.subscribe")));
  assert.ok(code.sections.some((s) => s.code.includes("players.set")));
  assert.ok(code.sections.every((s) => s.file !== "lib/game.js"));
  const { id, start } = await play({
    action: "start",
    name: "Test Sleigh",
    level: 0,
  });
  await until((data) => data.rows.some((r) => r.id === id && r.score === 0));
  await delay(1610);
  const update = {
    action: "update",
    start,
    seq: 0,
    elapsed: 1580,
    drops: [1123],
    score: 999999,
  };
  assert.equal((await play(update)).score, 150);
  await until((data) => data.rows.some((r) => r.id === id && r.score === 150));
  for (const data of latest)
    assert.doesNotMatch(JSON.stringify(data), /"seed"|"drops"|"key"/);
  await play({ ...update, action: "finish" });
  await until(
    (data) =>
      !data.rows.some((r) => r.id === id) &&
      data.bests.some((r) => r.id === id && r.score === 150),
  );
  console.log(
    "PASS: Day 19 verified live scores in two WebSocket clients and saved a personal best.",
  );
} finally {
  sockets.forEach((ws) => ws.close());
}
