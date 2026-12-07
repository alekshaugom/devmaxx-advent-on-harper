import test from "node:test";
import assert from "node:assert/strict";
import {
  admitRequest,
  policy,
  resolveCopy,
  admitBudget,
  input,
} from "../examples/day-05-launch-lab/lib/domain.js";
import {
  evictionIds,
  pageEntries,
  safeLink,
  validate,
  quota,
} from "../examples/day-06-commonroom/lib/domain.js";
import {
  profiles,
  schedule,
  sources,
} from "../examples/day-06-commonroom/lib/editorial.js";
import { requestClass } from "../hub/security.js";
test("launch cache exposes stale copies, expiry, and explicit invalidation", () => {
  const origin = { version: 2, destination: "/day/5/destination/2" };
  const r = {
    mode: "ttl",
    version: 2,
    cache: { version: 1, expiresAt: 15000 },
  };
  assert.deepEqual(
    [resolveCopy(r, origin, 100).hit, resolveCopy(r, origin, 100).stale],
    [true, true],
  );
  assert.equal(resolveCopy(r, origin, 15000).copy.version, 2);
  assert.equal(resolveCopy({ ...r, cache: null }, origin, 100).hit, false);
  assert.equal(
    resolveCopy({ ...r, mode: "direct" }, origin, 100).copy.version,
    2,
  );
});
test("launch budgets and run IDs reject unbounded work", () => {
  let q = {};
  for (let n = 0; n < 80; n++) q = admitBudget(q, 1000);
  assert.throws(() => admitBudget(q, 1000), /allowance/);
  assert.equal(admitBudget(q, 61000).count, 1);
  assert.throws(() => input({ run: "../../private" }, "request"));
  assert.throws(() => input({ mode: "unlimited" }, "start"));
});
test("retention removes oldest complete threads and indirect reshare replies", () => {
  const entries = [
    { id: "old", createdAt: 1 },
    { id: "reply", root: "old", createdAt: 8 },
    { id: "share", root: "old", createdAt: 9 },
    { id: "nested", root: "share", createdAt: 10 },
    { id: "new", createdAt: 11 },
    { id: "newreply", root: "new", createdAt: 12 },
  ];
  const gone = evictionIds(entries, 5);
  assert.deepEqual([...gone].sort(), ["nested", "old", "reply", "share"]);
  assert.ok(
    entries
      .filter((e) => !gone.has(e.id))
      .every((e) => !e.root || !gone.has(e.root)),
  );
  assert.equal(evictionIds(entries, 6).size, 0);
});
test("retention enforces cap across mixed recent and old content", () => {
  const rows = Array.from({ length: 1100 }, (_, n) => ({
    id: "p" + n,
    createdAt: n,
  }));
  const gone = evictionIds(rows);
  assert.equal(gone.size, 100);
  assert.ok(gone.has("p0"));
  assert.ok(!gone.has("p1099"));
});
test("feed pagination uses stable ID ties and selects followed authors", () => {
  const rows = Array.from({ length: 44 }, (_, n) => ({
    id: "p" + String(n).padStart(3, "0"),
    createdAt: 42,
    author: n % 2 ? "a" : "b",
    kind: "post",
  }));
  const first = pageEntries(rows, {}, []),
    second = pageEntries(rows, { before: first.next }, []);
  assert.equal(first.rows.length, 20);
  assert.equal(second.rows.length, 20);
  assert.equal(
    new Set([...first.rows, ...second.rows].map((r) => r.id)).size,
    40,
  );
  const following = pageEntries(rows, { viewer: "v", filter: "following" }, [
    { kind: "follow", actor: "v", target: "a" },
  ]);
  assert.ok(following.rows.every((r) => r.author === "a"));
});
test("guest inputs reject script links, oversized content and forged credential format", () => {
  for (const link of [
    "javascript:alert(1)",
    "http://example.com",
    "https://user:pass@example.com",
    "https://127.0.0.1",
    "https://[::1]/",
  ])
    assert.throws(() => safeLink(link));
  assert.equal(
    safeLink("https://example.com/story"),
    "https://example.com/story",
  );
  assert.throws(() =>
    validate({ actor: "person-1", token: "bad", text: "Hi" }, "post"),
  );
  assert.throws(() => validate({ name: "x".repeat(41) }, "join"));
});
test("shared community budgets reset on UTC windows and cap joins", () => {
  const c = {};
  for (let i = 0; i < 20; i++) quota(c, 1000, "join");
  assert.throws(() => quota(c, 1000, "join"), /profile/);
  quota(c, 86401000, "join");
  assert.equal(c.joins, 1);
  for (let i = 0; i < 39; i++) quota(c, 86401000);
  assert.throws(() => quota(c, 86401000), /resting/);
});
test("editorial schedule spans November–December without missing parents or premature sources", () => {
  assert.equal(profiles.length, 30);
  const ids = new Set(),
    posts = new Map();
  let prev = 0;
  for (const event of schedule) {
    assert.ok(event.createdAt >= prev);
    prev = event.createdAt;
    assert.ok(!ids.has(event.id));
    ids.add(event.id);
    if (event.root) assert.ok(posts.has(event.root));
    if (event.target) assert.ok(posts.has(event.target));
    if (event.card)
      assert.ok(event.createdAt >= Date.parse(event.card.available));
    if (event.kind === "post") posts.set(event.id, event);
  }
  assert.equal(posts.size, 122);
  assert.equal(
    new Date(schedule[0].createdAt).toISOString().slice(0, 10),
    "2026-11-01",
  );
  assert.equal(
    new Date(schedule.at(-1).createdAt).toISOString().slice(0, 10),
    "2026-12-31",
  );
  assert.equal(new Set([...posts.values()].map((e) => e.author)).size, 30);
  assert.equal(Object.keys(sources).length, 4);
});
test("weekend read and mutation traffic are separated from older days", () => {
  assert.equal(
    requestClass({ pathname: "/day/6/api/state", method: "POST" }),
    "weekendRead",
  );
  assert.equal(
    requestClass({ pathname: "/day/6/api/post", method: "POST" }),
    "weekendWrite",
  );
  assert.equal(
    requestClass({ pathname: "/day/5/api/request", method: "POST" }),
    "weekendWrite",
  );
  assert.equal(
    requestClass({ pathname: "/day/6/app.js", method: "GET" }),
    "static",
  );
});
test("new demos retain the existing daily-page frame and walkthrough methodology", async () => {
  const { readFile } = await import("node:fs/promises");
  for (const [day, dir] of [
    [5, "day-05-launch-lab"],
    [6, "day-06-commonroom"],
  ]) {
    const html = await readFile(
      new URL(`../examples/${dir}/web/index.html`, import.meta.url),
      "utf8",
    );
    for (const marker of [
      'class="site-header"',
      'class="intro-note"',
      "What Harper is doing",
      "Things to try",
      `data-code-walkthrough="${day}"`,
      `/day/${day}/frame.css`,
    ])
      assert.ok(html.includes(marker), `${day}: ${marker}`);
    assert.ok(!html.includes('class="wordmark"'));
  }
});

test("exploration defaults to 60 while explicit rejection and legacy runs keep the small policy", () => {
  const start = input({ mode: "ttl" }, "start");
  assert.equal(start.experiment, "explore");
  assert.deepEqual(policy(start), { limit: 60, allowance: 60 });
  assert.deepEqual(
    policy(input({ mode: "ttl", experiment: "rejection" }, "start")),
    { limit: 12, allowance: 8 },
  );
  assert.deepEqual(policy({}), { limit: 12, allowance: 8 });
  assert.throws(() => input({ mode: "ttl", experiment: "unlimited" }, "start"));
});

test("exploration permits four quick requests and refills at a bounded rate", () => {
  const run = {};
  for (let i = 0; i < 4; i++) admitRequest(run, 1000);
  assert.equal(run.nextRequestAt, 2800);
  assert.throws(() => admitRequest(run, 1000), /refilling/);
  assert.throws(() => admitRequest(run, 2799), /refilling/);
  admitRequest(run, 2800);
  assert.equal(run.nextRequestAt, 4600);
  for (let i = 0; i < 4; i++) admitRequest(run, 100000);
  assert.throws(() => admitRequest(run, 100000), /refilling/);
});
