import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
const base = process.env.TEST_BASE_URL || "http://localhost:10426",
  prefix = "/day/12/api/booth/";
const dir = await mkdtemp(join(tmpdir(), "booth-check-"));
let cookie;
const ids = [];
async function req(path, body, custom = {}) {
  const r = await fetch(base + prefix + path, {
    ...custom,
    headers: {
      ...(cookie ? { Cookie: cookie } : {}),
      ...(body ? { "Content-Type": "application/json", Origin: base } : {}),
      ...custom.headers,
    },
    ...(body ? { method: "POST", body: JSON.stringify(body) } : {}),
  });
  return r;
}
try {
  const home = await fetch(base + "/day/12/");
  const homeText = await home.text();
  assert.match(homeText, /Video Booth/);
  assert.match(homeText, /aria-current="page"\s*>\s*Video Booth/);
  const premiereText = await (await fetch(base + "/day/12/premiere/")).text();
  assert.match(premiereText, /aria-current="page">Premiere/);
  assert.match(premiereText, /Play premiere/);
  assert.equal(homeText.match(/<header[\s\S]*?<\/header>/)[0], premiereText.match(/<header[\s\S]*?<\/header>/)[0]);
  const page = await fetch(base + "/day/12/booth/");
  assert.equal(page.status, 200);
  assert.match(page.headers.get("permissions-policy"), /camera=\(self\)/);
  const r = await req("state");
  assert.equal(r.status, 200);
  cookie = r.headers.get("set-cookie").split(";")[0];
  const start = await r.json();
  assert.equal(start.capacity, 20);
  assert.equal(start.seat, null);
  assert.equal(
    (
      await req(
        "publish",
        { type: "video/webm", data: "bad" },
        { headers: { Origin: "https://example.com" } },
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await req("publish", {
        type: "video/webm",
        data: Buffer.from("not a video").toString("base64"),
      })
    ).status,
    422,
  );
  assert.equal(
    (await (await req("state")).json()).seat,
    null,
    "Failed encoding must not claim a seat",
  );
  const source = join(dir, "source.webm");
  execFileSync("ffmpeg", [
    "-v",
    "error",
    "-f",
    "lavfi",
    "-i",
    "testsrc2=size=360x360:rate=24",
    "-f",
    "lavfi",
    "-i",
    "sine=frequency=440",
    "-t",
    "1",
    "-c:v",
    "libvpx",
    "-b:v",
    "350k",
    "-c:a",
    "libopus",
    "-y",
    source,
  ]);
  const data = (await readFile(source)).toString("base64");
  for (let i = 0; i < 3; i++) {
    const r = await req("publish", {
      type: "video/webm",
      data,
      promptId: "duck-sized",
    });
    const clip = await r.json();
    assert.equal(r.status, 200, JSON.stringify(clip));
    ids.push(clip.id);
    const info = await (await req("info/" + clip.id)).json();
    assert.equal(info.prompt.id, "duck-sized");
    assert.match(info.prompt.text, /horse-sized duck/);
    assert.ok(clip.bytes <= 1000000);
    const thumb = await req("thumbnail/" + clip.id);
    assert.equal(thumb.status, 200);
    assert.equal(thumb.headers.get("content-type"), "image/jpeg");
    const jpeg = Buffer.from(await thumb.arrayBuffer());
    assert.equal(jpeg[0], 255);
    assert.equal(jpeg[1], 216);
    assert.ok(jpeg.length <= 40000);
    assert.ok(clip.expiresAt > Date.now() + 47 * 3600000);
  }
  const state = await (await req("state")).json();
  assert.equal(state.seat.used, 3);
  if (process.env.TEST_SECONDARY_BASE) {
    const remote=await fetch(process.env.TEST_SECONDARY_BASE+prefix+'state',{headers:{Cookie:cookie}});
    assert.equal(remote.status,200);
    const remoteState=await remote.json();
    assert.equal(remoteState.seat.expiresAt,state.seat.expiresAt);
    assert.deepEqual(remoteState.clips.map(c=>c.id).sort(),state.clips.map(c=>c.id).sort());
    const remoteMedia=await fetch(process.env.TEST_SECONDARY_BASE+prefix+'media/'+ids[0],{headers:{Range:'bytes=0-99'}});
    assert.equal(remoteMedia.status,206);assert.equal((await remoteMedia.arrayBuffer()).byteLength,100);
  }
  assert.equal(state.clips.length, 3);
  assert.ok(state.clips.every((c) => c.prompt.id === "duck-sized"));
  assert.ok(state.seat.expiresAt < Date.now() + 24 * 3600000 + 1000);
  assert.equal(
    (await req("publish", { type: "video/webm", data })).status,
    429,
  );
  const media = await req("media/" + ids[0]);
  assert.equal(media.status, 200);
  assert.equal(media.headers.get("cache-control"), "no-store");
  const mp4 = Buffer.from(await media.arrayBuffer());
  assert.match(mp4.subarray(0, 32).toString(), /ftyp/);
  const part = await req("media/" + ids[0], undefined, {
    headers: { Range: "bytes=0-99" },
  });
  assert.equal(part.status, 206);
  assert.equal((await part.arrayBuffer()).byteLength, 100);
  assert.equal(
    (
      await req(
        "delete",
        { id: ids[0] },
        { headers: { Cookie: "booth_visitor=" + "a".repeat(48) } },
      )
    ).status,
    403,
  );
  for (const id of ids) {
    assert.equal((await req("delete", { id })).status, 200);
    assert.equal((await req("media/" + id)).status, 410);
    assert.equal((await req("thumbnail/" + id)).status, 410);
  }
  assert.equal(
    (await (await req("state")).json()).seat.used,
    0,
    "Deleted clips must free their slots",
  );
  const replace = await req("publish", {
    type: "video/webm",
    data,
    promptId: "tiny-joy",
  });
  assert.equal(replace.status, 200);
  ids.push((await replace.json()).id);
  const replaced = await (await req("state")).json();
  assert.equal(replaced.seat.used, 1);
  assert.equal(replaced.seat.expiresAt, state.seat.expiresAt);
  for (const path of ["/BoothClip/", "/BoothControl/"])
    assert.ok([401, 403, 404].includes((await fetch(base + path)).status));
  assert.equal((await req("gallery")).status, 404);
  console.log(
    "PASS: host gate, camera policy, origin protection, invalid video rejection, seat-on-success, 3 clips per seat, real FFmpeg encoding and Blob playback, range response, owner deletion, 48h expiry metadata, replacement slot without extending the seat, JPEG thumbnails, private tables and no gallery.",
  );
} finally {
  for (const id of ids) await req("delete", { id }).catch(() => {});
  await rm(dir, { recursive: true, force: true });
}
