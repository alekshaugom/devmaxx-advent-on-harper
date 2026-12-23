// Deliberately pinned to the isolated local instance. This is not a Fabric test.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
const base = "http://localhost:10426";
const api = "/day/20/api/";
const post = (path, body, cookie = "", origin = base) =>
  fetch(base + path, {
    method: "POST",
    headers: { origin, cookie, "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(6000),
  });
const day = (await (await fetch(base + "/days.json")).json())[19];
assert.equal(day.status, "published");
assert.equal(day.href, "/day/20/");
assert(!day.preview);
assert.match(await (await fetch(base + "/day/20/")).text(), /Local|Pulse/);
assert.match(
  await (await fetch(base + "/day/11/")).text(),
  /day\/20\/presence.js/,
);
for (const table of ["PulseBatch", "PulseTab", "PulseMarker"])
  assert.equal((await fetch(base + "/" + table + "/")).status, 404);
assert.equal(
  (await post(api + "probe", {}, "", "https://example.com")).status,
  403,
);
assert.equal(
  (await post(api + "presence", { tab: "bad", day: 20 })).status,
  400,
);
const probe = await (await post(api + "probe", {})).json();
assert.equal(probe.source, "local");
assert.equal(probe.peer, "local");
assert.equal(probe.confirmed, true);
const follow = await post(api + "follow", { enabled: true });
const cookie = follow.headers.get("set-cookie").split(";")[0];
assert.match(cookie, /^pulse_follow=[a-f0-9]{32}$/);
const controller = new AbortController();
const timeout = setTimeout(() => controller.abort(), 12000);
async function* frames(index) {
  const r = await fetch(base + api + "feed", {
    headers: { accept: "text/event-stream", cookie: index === 0 ? cookie : "" },
    signal: controller.signal,
  });
  assert.equal(r.status, 200);
  let buffer = "";
  for await (const chunk of r.body.pipeThrough(new TextDecoderStream())) {
    buffer += chunk;
    const lines = buffer.split("\n");
    buffer = lines.pop();
    for (const line of lines)
      if (line.startsWith("data:")) {
        const f = JSON.parse(line.slice(5));
        assert.equal(f.region, "local");
        assert.equal(f.viewerState, null);
        assert(!line.includes("127.0.0.1"));
        assert(!line.includes(cookie.split("=")[1]));
        assert(!line.includes('"tag"'));
        assert.equal(f.following, index === 0);
        yield f;
      }
  }
}
try {
  const viewers = Array.from({ length: 20 }, (_, i) => frames(i));
  await Promise.all(viewers.map((viewer) => viewer.next()));
  const tab = randomBytes(16).toString("hex");
  const start = Date.now();
  assert.equal((await post(api + "presence", { tab, day: 11 })).status, 200);
  const generated = await post(
    "/day/11/api/generate",
    { worker: 0, count: 1 },
    cookie,
  );
  assert.equal(generated.status, 200);
  const ids = await Promise.all(
    viewers.map(async (viewer, i) => {
      let event, active;
      for await (const frame of viewer) {
        active ||= frame.presence[11]?.local;
        event ||= frame.events.find(
          (e) => e.name === "Generate IDs" && e.at >= start,
        );
        if (event && active) {
          assert.equal(event.mine, i === 0);
          assert.equal(event.state, null);
          assert(frame.origins.unknown >= 1);
          assert.equal(event.status, 200);
          return event.id;
        }
      }
      throw Error("Feed ended early");
    }),
  );
  assert.equal(new Set(ids).size, 1);
  console.log(
    "20 local streams saw the same Day 11 request and active tab. Only the opted-in viewer saw a highlight. Elapsed " +
      (Date.now() - start) +
      " ms.",
  );
} finally {
  clearTimeout(timeout);
  controller.abort();
}
assert.match(
  (await post(api + "follow", { enabled: false }, cookie)).headers.get(
    "set-cookie",
  ),
  /Max-Age=0/,
);

// Check the actual feed after the shared request handler extracts the public
// action. A normal heartbeat and a clock refresh must both stay silent.
const viewer = randomBytes(16).toString("hex");
const tracked = await post(api + "follow", { enabled: true });
const token = tracked.headers.get("set-cookie").split(";")[0];
const expected = new Set(["Send a pulse", "Play premiere", "Track parcel",
  "Run incident replay", "Start cocoa simulation", "Replay midnight", "Launch firework"]);
const stream = await fetch(base + api + "feed", {
  headers: { accept: "text/event-stream", cookie: token },
  signal: AbortSignal.timeout(18000),
});
assert.equal(stream.status, 200);
for (const [day, action] of [[12,"play"], [24,"parcel"], [25,"play"], [30,"start"],
  [30,undefined], [31,"replay"]]) {
  assert.equal((await post(api+"presence", { tab: viewer, day, action }, token)).status, 200);
}
assert.equal((await post(api+"probe", {}, token)).status, 200);
for (const launch of [undefined, randomBytes(16).toString("hex")])
  assert.equal((await post("/day/31/api/room", {viewer,launch},token)).status,200);
let buffer = "";
for await (const chunk of stream.body.pipeThrough(new TextDecoderStream())) {
  const lines = (buffer + chunk).split("\n");
  buffer = lines.pop();
  for (const line of lines) if (line.startsWith("data:")) {
    assert.ok(!line.includes(viewer));
    for (const event of JSON.parse(line.slice(5)).events.filter(e=>e.mine)) {
      assert.equal(event.status, 200);
      assert.ok(expected.delete(event.name), event.name);
    }
  }
  if (!expected.size) break;
}
assert.equal(expected.size, 0);
console.log("Pulse received the probe, browser controls and live launch.");
