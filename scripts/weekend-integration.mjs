import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
const base = process.env.BASE_URL || "http://localhost:10426";
const host = new URL(base);
if (
  !["localhost", "127.0.0.1"].includes(host.hostname) ||
  host.port !== "10426"
)
  throw Error("Weekend checks only run on isolated localhost:10426.");
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
async function request(path, data) {
  const r = await fetch(
    base + path,
    data
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }
      : {},
  );
  const value = await r.json();
  return { status: r.status, value };
}
async function post(day, action, data) {
  const r = await request(`/day/${day}/api/${action}`, data);
  assert.ok(
    r.status < 300,
    `${action}: ${r.status} ${JSON.stringify(r.value)}`,
  );
  return r.value;
}
for (const day of [5, 6])
  for (const asset of ["/", "/app.js", "/style.css", "/code.json"])
    assert.equal((await fetch(`${base}/day/${day}${asset}`)).status, 200);
for (const mode of ["direct", "ttl", "invalidate"]) {
  const run = await post(5, "start", { mode, experiment: "rejection" });
  let v = await post(5, "request", { run: run.id });
  assert.equal(v.receipt.version, 1);
  await post(5, "change", { run: run.id });
  v = await post(5, "request", { run: run.id });
  assert.equal(v.receipt.version, mode === "ttl" ? 1 : 2);
  assert.equal(v.receipt.stale, mode === "ttl");
  if (mode === "direct") {
    const results = await Promise.all(
      Array.from({ length: 10 }, () => post(5, "request", { run: run.id })),
    );
    assert.equal(results.filter((x) => x.receipt.status === 429).length, 4);
    const state = (await request("/day/5/api/state/" + run.id)).value;
    assert.equal(state.accepted, 8);
    assert.equal(state.persistedClicks, 8);
    assert.equal(state.attempts, 12);
    assert.equal(
      (await request("/day/5/api/request", { run: run.id })).status,
      409,
    );
  }
}
console.log(
  "PASS Day 5: strategies, stale/fresh destinations, concurrent bounded admission, persisted reconciliation.",
);
// Let the ingress minute allowance roll before guest tests if needed.
await pause(1200);
let state = await post(6, "state", { viewer: "all" });
assert.equal(state.profiles.filter((p) => p.fictional).length, 30);
assert.ok(state.entries.length > 0);
assert.ok(state.entries.every((e) => e.createdAt <= Date.now()));
assert.ok(!JSON.stringify(state).includes("tokenHash"));
const second = await post(6, "state", { viewer: "all", before: state.next });
assert.ok(
  !second.entries.some((e) => state.entries.some((a) => a.id === e.id)),
);
const image = await fetch(base + "/day/6/api/photo/tree");
assert.equal(image.status, 200);
assert.equal(image.headers.get("content-type"), "image/webp");
assert.ok((await image.arrayBuffer()).byteLength > 1000);
const guest = await post(6, "join", {
  name: "Integration guest",
  bio: "Temporary local verification",
});
const auth = { actor: guest.profile.id, token: guest.token };
assert.equal(
  (
    await request("/day/6/api/post", {
      ...auth,
      token: "0".repeat(48),
      text: "forged",
    })
  ).status,
  403,
);
assert.equal(
  (
    await request("/day/6/api/post", {
      ...auth,
      link: "javascript:alert(1)",
      text: "invalid",
    })
  ).status,
  400,
);
const controller = new AbortController();
const stream = await fetch(base + "/day/6/api/events", {
  headers: { Accept: "text/event-stream" },
  signal: controller.signal,
});
assert.equal(stream.status, 200);
const reader = stream.body.getReader();
let observed = "";
const read = (async () => {
  while (!observed.includes("changed")) {
    const r = await reader.read();
    if (r.done) break;
    observed += new TextDecoder().decode(r.value);
  }
})();
const timer = setTimeout(() => controller.abort(), 15000);
const entry = await post(6, "post", {
  ...auth,
  text: "A local verification story <script>literal text</script>",
  link: "https://example.com/positive",
  photo: "table",
});
await read;
clearTimeout(timer);
controller.abort();
assert.match(observed, /changed/);
await pause(1100);
await post(6, "like", { ...auth, target: entry.id });
await pause(1100);
const reply = await post(6, "comment", {
  ...auth,
  target: entry.id,
  text: "A durable reply.",
});
await pause(1100);
await post(6, "reshare", { ...auth, target: entry.id });
state = await post(6, "state", {
  viewer: guest.profile.id,
  actor: guest.profile.id,
});
const item = state.entries.find((e) => e.id === entry.id);
assert.equal(item.likes, 1);
const inspectShards = (await request("/days.json")).value[16].href;
if (inspectShards) {
  const { groups } = await post(17, "partitions", {});
  assert.deepEqual(groups.flatMap(group => group[entry.id] ?? []), [1]);
}
assert.equal(item.comments, 1);
assert.equal(item.reshares, 1);
assert.equal(item.liked, true);
const thread = (await request("/day/6/api/thread/" + entry.id)).value;
assert.equal(thread.comments[0].id, reply.id);
await pause(1100);
const oldFollowing = state.following.length;
await post(6, "follow", { ...auth, target: "person-7" });
state = await post(6, "state", { viewer: guest.profile.id });
assert.equal(state.following.length, oldFollowing + 1);
await pause(1100);
await post(6, "delete", { ...auth, target: entry.id });
assert.equal((await request("/day/6/api/thread/" + entry.id)).status, 404);
state = await post(6, "state", { viewer: "all" });
assert.ok(!state.retainedIds.includes(reply.id));
if (inspectShards) {
  const { groups } = await post(17, "partitions", {});
  assert.ok(groups.every(group => !Object.hasOwn(group, entry.id)));
}
for (const path of [
  "/CommunityProfile/",
  "/CommunityEntry/",
  "/CommunityEdge/",
  "/CommunityControl/",
  "/CommunityPhoto/",
  "/LaunchRun/",
  "/LaunchClick/",
])
  assert.ok([401, 403, 404].includes((await fetch(base + path)).status), path);
await writeFile(
  new URL("../.harper/weekend-verification.json", import.meta.url),
  JSON.stringify({ guest, verifiedAt: Date.now(), revision: state.revision }),
  { mode: 0o600 },
);
console.log(
  "PASS Day 6: historical seed, pagination, Blob delivery, guest identity, authorization, posting, native SSE, likes/comments/reshares/follows, cascading deletion, private tables.",
);
// A shared live session is one server-controlled run, regardless of viewer count.
if (process.env.LIVE_CHECK === "1") {
  const first = await post(6, "live", {});
  const other = await post(6, "live", {});
  assert.equal(first.live.id, other.live.id);
  const deadline = Date.now() + 95000;
  let observed;
  do {
    await pause(5000);
    observed = (await post(6, "state", {})).stats.live;
    assert.equal(observed.id, first.live.id);
    assert.ok(observed.completed <= 20);
  } while (observed.remaining > 0 && Date.now() < deadline);
  assert.equal(observed.completed, 20);
  assert.equal(observed.remaining, 0);
  await pause(5000);
  assert.equal((await post(6, "state", {})).stats.live.completed, 20);
  console.log(
    "PASS Day 6 live session: two starts share one ID, two workers produce exactly 20 actions, then stop.",
  );
}

// Exercise the default exploration policy with real requests, at its safe pace.
// Begin in a fresh ingress window after the other integration scenarios.
await pause(61000 - (Date.now() % 60000));
const exploration = await post(5, "start", { mode: "ttl" });
assert.equal(exploration.experiment, "explore");
assert.equal(exploration.limit, 60);
let explored;
for (let i = 0; i < 60; i++) {
  explored = await post(5, "request", { run: exploration.id });
  assert.equal(explored.receipt.status, 302);
  if (i === 0) {
    for (let burst = 0; burst < 3; burst++) {
      explored = await post(5, "request", { run: exploration.id });
      i++;
    }
    assert.equal(
      (await request("/day/5/api/request", { run: exploration.id })).status,
      429,
    );
    assert.equal(
      (await request("/day/5/api/state/" + exploration.id)).value.attempts,
      4,
    );
  }
  if (i < 59) await pause(1850);
}
assert.equal(explored.accepted, 60);
assert.equal(explored.rejected, 0);
assert.ok(explored.cacheHits > 0);
assert.ok(explored.originReads > 1);
const reconciled = (await request("/day/5/api/state/" + exploration.id)).value;
assert.equal(reconciled.persistedClicks, 60);
assert.equal(
  (await request("/day/5/api/request", { run: exploration.id })).status,
  409,
);
console.log(
  "PASS Day 5 exploration: default 60 accepted, cache hits and TTL expiry, server pacing without consuming allowance, 60 persisted clicks, bounded completion.",
);
