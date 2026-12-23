import test from "node:test";
import assert from "node:assert/strict";
import { calendarDays } from "../hub/calendar.js";
import { installSecurity, requestClass } from "../hub/security.js";
import {
  hosts,
  regionOf,
  classify,
  summarize,
  personalize,
  checkMarker,
} from "../examples/day-20-pulse/lib/model.js";

test("Pulse can be assembled without enabling calendar navigation", () => {
  const draft = {
    day: 20,
    title: "Multi-region",
    status: "planned",
    example: "day-20-pulse",
    unlisted: true,
  };
  for (const local of [false, true])
    assert.deepEqual(calendarDays([draft], local), [
      { day: 20, title: draft.title, status: "planned", href: null },
    ]);
  assert.equal(
    calendarDays([{ ...draft, status: "published" }], false, Date.UTC(2026, 11, 21))[0].href,
    "/day/20/",
  );
});
test("Pulse attributes shared actions and skips background traffic on days 17–19", () => {
  const like = "/day/6/api/like";
  assert.deepEqual(classify(like, "POST", undefined, "17"), [17, "Like post"]);
  assert.deepEqual(classify(like, "POST"), [6, "Like post"]);
  assert.equal(classify("/day/17/api/partitions", "POST"), undefined);
  const sync = "/day/18/api/sync";
  assert.deepEqual(classify(sync, "POST", "edit"), [18, "Edit document"]);
  assert.deepEqual(classify(sync, "POST", "comment"), [18, "Add comment"]);
  assert.equal(classify(sync, "POST"), undefined);
  assert.equal(classify(sync, "POST", "private text"), undefined);
  const play = "/day/19/api/play";
  assert.deepEqual(classify(play, "POST", "start"), [19, "Start game"]);
  assert.deepEqual(classify(play, "POST", "finish"), [19, "Finish game"]);
  assert.equal(classify(play, "POST", "update"), undefined);
});

test("Pulse uses the configured node identity only", () => {
  for (const [region, host] of Object.entries(hosts))
    assert.equal(regionOf(host), region);
  assert.equal(regionOf("unknown"), undefined);
});
test("Pulse only reports allowlisted actions, with no identifiers or payloads", () => {
  assert.deepEqual(classify("/day/7/api/action", "POST", "send"), [
    7,
    "Send message",
  ]);
  assert.deepEqual(classify("/day/7/api/action", "POST", "secret"), [
    7,
    "Chat action",
  ]);
  assert.deepEqual(classify("/day/15/api/action", "POST", "refund"), [
    15,
    "Refund gift",
  ]);
  assert.deepEqual(classify("/abc1234", "GET"), [1, "Follow short link"]);
  for (let day = 1; day <= 19; day++)
    assert.deepEqual(classify("/day/" + day + "/", "GET"), [day, "Open page"]);
  for (const path of [
    "/day/20/api/feed",
    "/day/15/api/state",
    "/day/7/api/state/secret",
    "/day/4/p/password",
    "/status",
    "/day/5/style.css",
    "/day/6/api/live",
  ]) {
    for (const method of ["GET", "POST"])
      assert.equal(classify(path, method), undefined);
  }
  assert.equal(classify("/day/7/api/action", "POST", "heartbeat"), undefined);
});
test("Pulse retains bounded, anonymous history and totals across regions", () => {
  const samples = Array.from({ length: 60 }, (_, id) => ({
    id,
    at: 90000 + id,
    tag: "private",
  }));
  const data = summarize(
    [
      { region: "west", count: 100, total: 200, samples },
      { region: "central", count: 1, total: 5, samples: [{ at: 1 }] },
    ],
    [
      { region: "west", day: 15, at: 99999 },
      { region: "central", day: 15, at: 98000 },
      { region: "west", day: 1, at: 100 },
    ],
    100000,
  );
  assert.deepEqual(data.presence, { 15: { west: 1, central: 1 } });
  assert.equal(data.regions.west.sampled, 40);
  assert.equal(data.events.length, 48);
  assert.equal(data.events[0].id, 59);
  for (const viewer of ["private", "another", undefined]) {
    const frame = personalize(data, viewer, new Set([59]));
    assert.equal(frame.events.length, 47);
    assert.equal(frame.events[0].mine, viewer === "private");
    assert(!JSON.stringify(frame).includes("private"));
  }
});
test("Marker confirmation needs a matching ID, source and distinct expected peer for Fabric", async () => {
  const probe = {
    id: "abc",
    source: "west",
    peer: "central",
    wait: async () => {},
  };
  let calls = 0;
  assert(
    await checkMarker({
      ...probe,
      read: async () => ({
        region: "central",
        id: "abc",
        source: ++calls > 2 ? "west" : null,
      }),
    }),
  );
  assert.equal(calls, 3);
  for (const bad of [{ id: "another" }, { source: "central" }])
    assert.equal(
      await checkMarker({
        ...probe,
        read: async () => ({ ...probe, ...bad, region: "central" }),
      }),
      false,
    );
  await assert.rejects(
    checkMarker({ ...probe, read: async () => ({ ...probe, region: "west" }) }),
    /Wrong destination/,
  );
});
test("Instrumentation exceptions leave app responses and Fabric status intact", async () => {
  let handle,
    calls = 0;
  installSecurity(
    {
      http(handler) {
        handle = handler;
      },
    },
    () => {
      calls++;
      throw Error("offline");
    },
  );
  for (const pathname of ["/day/15/", "/status"]) {
    const response = await handle(
      { method: "GET", pathname, headers: new Headers(), ip: "local" },
      async () => ({ status: 201, body: "ok" }),
    );
    assert.equal(response.status, 201);
  }
  assert.equal(calls, 1);
  assert.equal(requestClass({ pathname: "/day/20/api/probe" }), "pulseProbe");
});

test("Pulse shares the daily menu and exposes six source-derived walkthroughs", async () => {
  const { readFile } = await import("node:fs/promises");
  const { walkthroughData } = await import("../scripts/code-walkthroughs.mjs");
  const html = await readFile(
    new URL("../examples/day-20-pulse/web/index.html", import.meta.url),
    "utf8",
  );
  assert.match(html, /class="page-links"/);
  assert.match(html, /data-code-walkthrough="20"/);
  assert.doesNotMatch(html, /class="intro"/);
  const data = await walkthroughData(20);
  assert.equal(data.sections.length, 6);
  // A read in the writer's request scope would mask an uncommitted marker.
  assert.match(
    data.sections[0].code,
    /await transaction\(\s*\{\},\s*\(\) =>\s*Marker\.put/,
  );
  assert.match(
    data.sections[0].code,
    /transaction\(\s*\{\},\s*\(\) => read\(key\)/,
  );
  assert.match(data.sections[1].code, /Marker\.get/);
});

test("Only reuse the exact Premiere publication with matching Blob metadata", async () => {
  const { checkPublication } = await import("../scripts/day12-reuse-media.mjs");
  const release = {
    version: "v1",
    files: [{ name: "asset.ts", bytes: 4, sha256: "abcd" }],
  };
  const response =
    (version, etag) =>
    async (url, { method }) =>
      method === "HEAD"
        ? new Response(null, {
            headers: {
              "X-Media-Store": "Harper Blob",
              "X-Media-Version": version,
              ETag: etag,
              "Content-Length": "4",
            },
          })
        : Response.json({ version, publication: { ready: true, files: 1 } });
  assert.equal(
    await checkPublication(
      "https://example.com",
      release,
      response("v1", '"abcd"'),
    ),
    true,
  );
  assert.equal(
    await checkPublication(
      "https://example.com",
      release,
      response("v2", '"abcd"'),
    ),
    false,
  );
  await assert.rejects(
    checkPublication("https://example.com", release, response("v1", '"other"')),
    /Cannot confirm/,
  );
});

test("Pulse only maps trusted transport addresses to coarse US states", async () => {
  const { stateFor } = await import("../examples/day-20-pulse/lib/location.js");
  // Public range boundaries from the pinned DB-IP release, no visitor data.
  for (const ip of [
    "3.92.125.0",
    "3.92.125.255",
    "::ffff:3.92.125.1",
    "2001:428:3801:1::",
  ]) {
    assert.equal(stateFor({ ip }), "CO");
  }
  assert.equal(stateFor({ requestContext: { ip: "2.18.112.1" } }), "NY");
  assert.equal(stateFor({ ip: "1.178.100.1" }), "CA");
  for (const ip of [
    null,
    "bad",
    "::1",
    "127.0.0.1",
    "10.0.0.1",
    "192.0.2.1",
    "1.1.1.1",
  ]) {
    assert.equal(
      stateFor({
        ip,
        headers: new Headers({ "x-forwarded-for": "3.92.125.1" }),
      }),
      null,
    );
  }
});

test("Pulse groups visible tabs by state without sending tab IDs or stale locations", () => {
  const now = 100000;
  const tabs = ["CO", "CO", "NY", null, "CA"].map((state, i) => ({
    state,
    day: 7,
    region: "central",
    id: "private",
    at: i === 4 ? 100 : now,
  }));
  const summary = summarize([], tabs, now);
  assert.deepEqual(summary.origins, { CO: 2, NY: 1, unknown: 1 });
  assert.equal(summary.presence[7].central, 4);
  assert(!JSON.stringify(summary).includes("private"));
});

test("Pulse shows workshop actions once under the originating page and omits polls", () => {
  for (const path of ["/day/16/live/", "/day/16/sandbox/", "/day/16/"])
    assert.deepEqual(classify(path, "GET"), [16, "Open page"]);
  assert.deepEqual(classify("/day/21/", "GET"), [21, "Open page"]);
  const cmd = "/day/21/api/command";
  assert.deepEqual(classify(cmd, "POST", "order"), [21, "Schedule toys"]);
  assert.deepEqual(classify(cmd, "POST", "speed", "16"), [16, "Change machine speed"]);
  assert.equal(classify(cmd, "POST", "bogus"), undefined);
  assert.equal(classify("/day/21/api/state", "GET"), undefined);
  assert.equal(classify("/day/16/api/factory", "GET"), undefined);
});

test("Only confirmed cross-region responses add a Pulse hop", async t => {
  const { Readable } = await import("node:stream");
  const { hop } = await import("../examples/day-20-pulse/lib/model.js");
  let handle, seen = [], offline = false;
  installSecurity({ hostname: hosts.west, http(fn) { handle = fn; } },
    (_, action, status, ms, peer) => seen.push(hop("west", regionOf(peer))));
  t.mock.method(globalThis, "fetch", async url => {
    assert.equal(new URL(url).hostname, hosts.central);
    if (offline) throw Error("unreachable");
    return new Response(null, { status: 200 });
  });
  async function post(path, target, headers = {}) {
    const request = {
      pathname: "/day/" + path, method: "POST", ip: "local",
      headers: new Headers({ host: hosts.west, origin: "https://" + hosts.west,
        "content-type": "application/json", "x-workshop": target, "x-pulse-peer": hosts.central }),
      body: Readable.from([Buffer.from(JSON.stringify({action:"speed",session:"a".repeat(48),key:"free"}))])
    };
    await handle(request, async () => ({status: 200, headers}));
    return seen.at(-1);
  }
  for (const path of ["2/api/request","7/api/start","8/api/action",
    "12/api/booth/delete","13/api/action","21/api/command"])
    assert.deepEqual(await post(path,"central"), {peer:"central"},path);
  assert.deepEqual(await post("21/api/command","west"), {});
  for (const day of [18,22])
    assert.deepEqual(await post(day+"/api/sync","west",new Headers({"x-pulse-peer":hosts.central})),{peer:"central"});
  offline = true;
  assert.deepEqual(await post("21/api/command","central"), {});
  assert.deepEqual(hop("central","west"), {peer:"west"});
  assert.deepEqual(hop("local","west"), {});
  assert.deepEqual(hop("central","central"), {});
});
test("Drive records user actions without polling or staging noise", () => {
  assert.deepEqual(classify("/day/22/api/sync","POST","save"),[22,"Save file"]);
  for (const action of ["list","read","need","stage","unknown"])
    assert.equal(classify("/day/22/api/sync","POST",action),undefined);
});

test("Pulse tracks checkout and incident reads without reporting polling", () => {
  for (const n of [23, 24, 25])
    assert.deepEqual(classify('/day/' + n + '/', 'GET'), [n, 'Open page']);
  assert.deepEqual(classify('/day/23/api/checkout', 'POST'), [23, 'Submit checkout']);
  assert.deepEqual(classify('/day/25/api/recordings', 'GET'), [25, 'Load incident recordings']);
  assert.equal(classify('/day/24/api/parcels', 'POST'), undefined);
  assert.equal(classify('/day/25/api/recordings', 'POST'), undefined);
  assert.equal(classify('/day/25/scale.js', 'GET'), undefined);
  assert.equal(classify('/day/25/api/recordings', 'HEAD'), undefined);
});

test("Pulse tracks Day 27 opens and sends without counting subscriptions or polling", () => {
  assert.deepEqual(classify("/day/27/", "GET"), [27, "Open page"]);
  assert.deepEqual(classify("/day/27/api/room", "POST", "send"), [27, "Send village message or action"]);
  assert.equal(classify("/day/27/api/room", "POST"), undefined);
  assert.equal(classify("/day/27/api/events/live", "GET"), undefined);
  assert.equal(classify("/day/27/social-preview-v1.jpg", "GET"), undefined);
});

test("Pulse counts lodge actions without recording guest details or polling", () => {
  assert.deepEqual(classify("/day/26/", "GET"), [26, "Open page"]);
  const path = "/day/26/api/lodge";
  assert.deepEqual(classify(path, "POST", "hold"), [26, "Hold room"]);
  assert.deepEqual(classify(path, "POST", "pay"), [26, "Confirm stay"]);
  assert.equal(classify(path, "POST", "arbitrary input"), undefined);
  assert.equal(classify(path, "GET"), undefined);
  assert.equal(classify("/day/26/social-preview-v1.jpg", "GET"), undefined);
});
test("Exchange commands reach Pulse and automatic checks stay out of the feed",()=>{
 const path="/day/29/api/market"
 assert.deepEqual(classify(path,"POST","place"),[29,"Place stock order"])
 assert.deepEqual(classify(path,"POST","cancel"),[29,"Cancel stock order"])
 assert.equal(classify(path,"POST","view"),undefined)
 assert.equal(classify("/day/15/api/operations","GET"),undefined)
 const data=summarize([{region:"west",count:0,total:0,samples:[],polls:16,pollMs:48,pollErrors:1}],[],Date.now())
 assert.equal(data.regions.west.checks,16)
 assert.equal(data.regions.west.count,0)
 assert.deepEqual(data.events,[])
})

test("All 31 days have a page event and a distinct public action in Pulse", () => {
  // Day 17 uses Commonroom. Browser-only controls report through tab presence.
  const cases = [
    ["links"], ["request"], ["request"], ["create"], ["start"], ["post"],
    ["action","send"], ["action","send"], ["action","hold"], ["search"],
    ["generate"], ["presence","12/play",20], ["start"], ["start"], ["action","buy"],
    ["control"], ["like",undefined,6,"17"], ["sync","edit"], ["play","start"],
    ["probe"], ["command","rush"], ["sync","save"], ["checkout"],
    ["presence","24/parcel",20], ["presence","25/play",20], ["lodge","hold"],
    ["room","send"], ["town","commit"], ["market","place"],
    ["presence","30/start",20], ["room","launch"],
  ];
  assert.equal(cases.length, 31);
  cases.forEach(([path, action, route, hint], index) => {
    const day = index + 1;
    assert.deepEqual(classify('/day/'+day+'/', 'GET'), [day, 'Open page']);
    const event = classify('/day/'+(route ?? day)+'/api/'+path, 'POST', action, hint);
    assert.equal(event?.[0], day, 'Day '+day);
    assert.ok(event[1] && event[1] !== 'Open page');
  });
  for (const action of [undefined, "30/unknown", "31/start", "30/start/user-input"])
    assert.equal(classify("/day/20/api/presence", "POST", action), undefined);
  assert.equal(classify("/day/31/api/room", "POST"), undefined);
});
