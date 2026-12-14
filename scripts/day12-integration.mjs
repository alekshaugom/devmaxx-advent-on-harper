import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile, mkdir } from "node:fs/promises";
const base = process.env.TEST_BASE_URL || "http://localhost:10426";
const get = (p, o = {}) =>
  fetch(base + p, { ...o, signal: AbortSignal.timeout(30000) });
const release = JSON.parse(
  await readFile(
    new URL("../examples/day-12-premiere/lib/release.json", import.meta.url),
  ),
);
const catalog = await get("/day/12/api/catalog");
assert.equal(catalog.status, 200);
const c = await catalog.json();
assert.equal(c.assetCount, 87);
assert.equal(c.publication.ready, true);
const page = await get("/day/12/");
assert.equal(page.status, 200);
assert.match(
  page.headers.get("content-security-policy"),
  /media-src 'self' blob:/,
);
for (const p of [
  "/day/12/style.css",
  "/day/12/frame.css",
  "/day/12/theme.css",
  "/day/12/assets/social-preview-v1.png",
  "/day/12/app.js",
  "/day/12/model.js",
  "/day/12/vendor/hls.min.js",
  "/day/12/captions.vtt",
])
  assert.equal((await get(p)).status, 200, p);
const master = await (await get(c.manifest)).text();
assert.equal(
  master.split("\n").filter((x) => x.startsWith("#EXT-X-STREAM-INF")).length,
  5,
);
for (const level of [240, 360, 480, 720, 1080]) {
  const playlist = await (
    await get(`/day/12/media/${c.version}--${level}p.m3u8?mbps=2`)
  ).text();
  assert.match(playlist, /#EXT-X-ENDLIST/);
  assert.equal((playlist.match(/EXTINF/g) || []).length, 16);
  assert.ok(playlist.includes("?mbps=2"));
}
const path = `/day/12/media/${c.version}--240p-000.ts`;
const segment = await get(path);
assert.equal(segment.headers.get("x-media-store"), "Harper Blob");
assert.match(segment.headers.get("cache-control"), /immutable/);
const bytes = Buffer.from(await segment.arrayBuffer());
assert.equal(
  createHash("sha256").update(bytes).digest("hex"),
  release.files.find((f) => f.name === "240p-000.ts").sha256,
);
const etag = segment.headers.get("etag");
assert.equal(
  (await get(path, { headers: { "If-None-Match": etag } })).status,
  304,
);
const range = await get(path, { headers: { Range: "bytes=10-99" } });
assert.equal(range.status, 206);
assert.deepEqual(
  Buffer.from(await range.arrayBuffer()),
  bytes.subarray(10, 100),
);
assert.equal(
  (await get(path, { headers: { Range: "bytes=999999999-" } })).status,
  416,
);
assert.equal((await get(path + "?mbps=100")).status, 400);
assert.equal((await get("/day/12/media/no-such-file.ts")).status, 404);
const start = performance.now();
const paced = await get(path + "?mbps=2");
assert.equal(paced.headers.get("cache-control"), "no-store");
const pacedBytes = Buffer.from(await paced.arrayBuffer());
const elapsed = performance.now() - start;
assert.deepEqual(pacedBytes, bytes);
assert.ok(elapsed >= ((bytes.length * 8) / 2000) * 0.9, `Too fast: ${elapsed}`);
const id = "f".repeat(32),
  body = {
    id,
    startupMs: 2000,
    stallMs: 0,
    playedSeconds: 10,
    segments: 2,
    bytes: 12345,
    quality: 240,
  };
const saved = await get("/day/12/api/measurements", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});
assert.equal(saved.status, 200);
assert.equal((await saved.json()).saved, true);
assert.equal(
  (
    await get("/day/12/api/measurements", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, bytes: -1 }),
    })
  ).status,
  400,
);
for (const p of [
  "/PremiereAsset/",
  "/PremiereRelease/",
  "/PremiereReport/",
  "/day/12/lib/media/original.mp4",
])
  assert.ok([401, 403, 404].includes((await get(p)).status), p);
const proof = {
  at: new Date().toISOString(),
  base,
  version: c.version,
  assets: c.assetCount,
  segmentBytes: bytes.length,
  pacedMilliseconds: Math.round(elapsed),
  expectedMilliseconds: Math.round((bytes.length * 8) / 2000),
  checks: [
    "HLS playlists",
    "Harper Blob checksum",
    "immutable cache headers",
    "ETag 304",
    "byte range 206",
    "invalid range 416",
    "real 2 Mbps pacing",
    "report validation",
    "private tables",
    "CSP",
  ],
};
await mkdir(new URL("../output/day12/", import.meta.url), { recursive: true });
await writeFile(
  new URL("../output/day12/integration-evidence.json", import.meta.url),
  JSON.stringify(proof, null, 2),
);
console.log("PASS: Day 12", JSON.stringify(proof));
