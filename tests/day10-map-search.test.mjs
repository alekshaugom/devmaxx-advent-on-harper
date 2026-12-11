import test from "node:test";
import assert from "node:assert/strict";
import { groupRivers } from "../examples/day-10-river-atlas/lib/group-rivers.js";
import { riverMapView } from "../examples/day-10-river-atlas/web/map-links.js";

const geometry = {
  status: "derived",
  geometryId: "US:123",
  sourceUrl: "https://example.org",
  upstreamLat: 39,
  upstreamLon: -105,
  downstreamLat: 41,
  downstreamLon: -100,
};
test("same supported extent groups aliases, while namesakes and differing sections remain separate", () => {
  const rows = [
    {
      id: "1",
      name: "River A",
      geometry,
      aliases: ["A River"],
      countryCode: "US",
    },
    { id: "2", name: "River A", geometry, countryCode: "US" },
    {
      id: "3",
      name: "River A",
      geometry: { ...geometry, upstreamLat: 40 },
      countryCode: "US",
    },
    {
      id: "4",
      name: "River A",
      geometry: { status: "unresolved" },
      countryCode: "MX",
    },
  ];
  const groups = groupRivers(rows);
  assert.equal(groups.length, 3);
  assert.deepEqual(
    groups[0].records.map((r) => r.id),
    ["1", "2"],
  );
  assert.ok(groups[0].aliases.includes("A River"));
  assert.equal(rows[0].records, undefined);
});
test("map embeds supported endpoints and labels unresolved fallback honestly", () => {
  const mapped = riverMapView({ geometry, lat: 30, lon: -90 });
  const url = new URL(mapped.url);
  assert.equal(url.origin, "https://www.openstreetmap.org");
  assert.equal(url.pathname, "/export/embed.html");
  assert.equal(url.searchParams.get("marker"), "41,-100");
  assert.deepEqual(
    mapped.endpoints.map(({ lat, lon }) => ({ lat, lon })),
    [
      { lat: 39, lon: -105 },
      { lat: 41, lon: -100 },
    ],
  );
  const reference = riverMapView({
    geometry: { status: "unresolved" },
    lat: 30,
    lon: -90,
  });
  assert.equal(new URL(reference.url).searchParams.get("marker"), "30,-90");
  assert.equal(reference.endpoints, undefined);
  assert.match(reference.caption, /not a verified source or mouth/);
  assert.equal(riverMapView({ lat: null, lon: -90 }), null);
});

test("global identities choose the full South Platte extent even when a lower-section alias matches first", async () => {
  const { readFile } = await import("node:fs/promises");
  const manifest = JSON.parse(
    await readFile(
      new URL(
        "../examples/day-10-river-atlas/lib/river-identities.json",
        import.meta.url,
      ),
    ),
  );
  const ids = new Map(
    manifest.groups.flatMap((g) => g.members.map((id) => [id, g])),
  );
  const lower = {
    id: "5699716",
    name: "South Platte River",
    aliases: ["South Platte"],
    countryCode: "US",
    geometry: { status: "unresolved" },
  };
  const full = {
    id: "5439679",
    name: "South Platte River",
    countryCode: "US",
    geometry,
  };
  const result = groupRivers([lower, full], ids);
  assert.equal(result.length, 1);
  assert.equal(result[0].id, full.id);
  assert.deepEqual(result[0].geometry, geometry);
  assert.equal(result[0].records.length, 2);
  assert.equal(ids.get("4682632").id, ids.get("10172839").id);
  assert.equal(ids.get("4013157"), undefined); // Different Colorado River, never name-merged.
  const members = manifest.groups.flatMap((g) => g.members);
  assert.equal(new Set(members).size, members.length);
  assert.equal(
    manifest.sourceRecords - members.length + manifest.groups.length,
    manifest.consolidatedEntries,
  );
});

test("South Channel reaches appear once under their parent without fabricating a continuous extent", async () => {
  const { readFile } = await import("node:fs/promises");
  const manifest = JSON.parse(
    await readFile(
      new URL(
        "../examples/day-10-river-atlas/lib/river-identities.json",
        import.meta.url,
      ),
    ),
  );
  const group = manifest.groups.find((g) => g.id === "5075323");
  assert.deepEqual(group.members, [
    "5073039",
    "5075323",
    "5079175",
    "5079177",
    "5079178",
  ]);
  const index = new Map(group.members.map((id) => [id, group]));
  const parent = {
    id: "5075323",
    name: "Platte River",
    countryCode: "US",
    geometry: { status: "unresolved" },
  };
  const channel = {
    id: "5079177",
    name: "South Channel Platte River",
    countryCode: "US",
    geometry,
  };
  const [result] = groupRivers([channel, parent], index);
  assert.equal(result.name, "Platte River");
  assert.equal(result.geometry.status, "unresolved");
  assert.ok(result.aliases.includes("South Channel Platte River"));
  const map = riverMapView(result);
  assert.equal(map.label, "Parent river overview");
  assert.equal(new URL(map.url).searchParams.has("marker"), false);
  assert.match(map.caption, /remains unresolved/);
});

test("full audit accounts for every country and marks uncertain relationships without inventing extents", async () => {
  const { readFile } = await import("node:fs/promises");
  const manifest = JSON.parse(
    await readFile(
      new URL(
        "../examples/day-10-river-atlas/lib/river-identities.json",
        import.meta.url,
      ),
    ),
  );
  assert.equal(manifest.audit.recordsEvaluated, manifest.sourceRecords);
  assert.equal(
    Object.values(manifest.audit.recordsByCountry).reduce((a, b) => a + b, 0),
    manifest.sourceRecords,
  );
  assert.deepEqual(Object.keys(manifest.audit.recordsByCountry).sort(), [
    "CA",
    "MX",
    "US",
  ]);
  assert.equal(
    manifest.audit.unresolvedCandidateRecords,
    manifest.unresolvedIdentityIds.length,
  );
  for (const g of manifest.groups) {
    assert.ok(g.members.includes(g.id));
    assert.deepEqual(Object.keys(g.memberRoles).sort(), [...g.members].sort());
    assert.ok(g.evidence.length || g.reviewSource);
  }
  const identity = {
    id: "1",
    kind: "shared_identity",
    members: ["1", "2"],
    geometryOverride: {
      status: "unresolved",
      reason: "identity_extent_conflict",
    },
  };
  const result = groupRivers(
    [
      { id: "2", name: "Creek", geometry, identityUnresolved: true },
      { id: "1", name: "Creek", geometry },
    ],
    new Map([
      ["1", identity],
      ["2", identity],
    ]),
  )[0];
  assert.equal(result.geometry.status, "unresolved");
  assert.equal(result.identityUnresolved, true);
  assert.equal(result.records[0].id, "1");
});

test("second review groups border sections while withholding unverified combined endpoints", async () => {
  const { readFile } = await import("node:fs/promises");
  const manifest = JSON.parse(
    await readFile(
      new URL(
        "../examples/day-10-river-atlas/lib/river-identities.json",
        import.meta.url,
      ),
    ),
  );
  const review = JSON.parse(
    await readFile(
      new URL(
        "../examples/day-10-river-atlas/lib/identity-review.json",
        import.meta.url,
      ),
    ),
  );
  assert.equal(review.records.length, 1593);
  assert.equal(new Set(review.records.map((r) => r.id)).size, 1593);
  for (const r of review.records) assert.ok(r.checks.length);
  for (const [parent, child] of [
    ["3532104", "11279245"],
    ["5060896", "6100820"],
    ["6163093", "6163091"],
    ["6165283", "6165282"],
  ]) {
    const identity = manifest.groups.find((g) => g.id === parent);
    assert.ok(identity.members.includes(child));
    const [row] = groupRivers(
      [
        { id: child, name: "Section", geometry },
        { id: parent, name: "River", geometry },
      ],
      new Map(identity.members.map((id) => [id, identity])),
    );
    assert.equal(row.geometry.status, "unresolved");
    const map = riverMapView(row);
    assert.equal(new URL(map.url).searchParams.has("marker"), false);
    assert.match(map.caption, /national mapped sections/);
  }
  assert.ok(manifest.unresolvedIdentityIds.includes("3527391")); // Unrelated Oaxaca Río Grande stays separate.
  assert.ok(
    !manifest.groups
      .find((g) => g.id === "3532104")
      .members.includes("3527391"),
  );
  assert.deepEqual(
    Object.keys(manifest.unresolvedIdentityReasons).sort(),
    [...manifest.unresolvedIdentityIds].sort(),
  );
});

test("reported coordinates remain mappable without verified geometry, including partial endpoints", () => {
  const endpoint = {
    status: "both",
    sourceLat: 40.4722,
    sourceLon: -105.8261,
    mouthLat: 31.815,
    mouthLon: -114.8,
  };
  const row = {
    geometry: { status: "unresolved" },
    endpoint,
    overview: { west: -120, south: 30, east: -100, north: 45 },
  };
  const view = riverMapView(row);
  assert.deepEqual(
    view.endpoints.map((p) => p.role),
    ["start", "end"],
  );
  assert.ok(view.endpoints.every((p) => p.basis === "reported"));
  assert.match(view.caption, /may describe a section/);
  const mouthOnly = riverMapView({
    ...row,
    endpoint: { status: "mouthOnly", mouthLat: 31.815, mouthLon: -114.8 },
  });
  assert.equal(mouthOnly.endpoints.length, 1);
  assert.equal(mouthOnly.endpoints[0].role, "end");
  assert.match(mouthOnly.caption, /Only the mouth/);
  const sourceOnly = riverMapView({
    ...row,
    endpoint: { status: "sourceOnly", sourceLat: 40, sourceLon: -105 },
  });
  assert.equal(sourceOnly.endpoints[0].role, "start");
  assert.match(sourceOnly.caption, /Only the start/);
  const bad = riverMapView({
    ...row,
    endpoint: {
      status: "both",
      sourceLat: null,
      sourceLon: 0,
      mouthLat: 95,
      mouthLon: -114,
    },
  });
  assert.equal(bad.endpoints, undefined);
  const preferred = riverMapView({ ...row, geometry });
  assert.ok(preferred.endpoints.every((p) => p.basis === "geometry"));
});
