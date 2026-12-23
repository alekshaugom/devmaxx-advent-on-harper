import assert from "node:assert/strict";
import { riverMapView } from "../examples/day-10-river-atlas/web/map-links.js";
import { mkdir, readFile, writeFile } from "node:fs/promises";
const base = process.env.TEST_BASE_URL || "http://localhost:10426";
if (!/^http:\/\/(localhost|127\.0\.0\.1):10426$/.test(base))
  throw Error(
    "Run the pilot verification on this project’s isolated local instance.",
  );
// Direct local runs need the same import readiness gate as CI.
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
execFileSync(process.execPath, [
  fileURLToPath(new URL("./day10-wait-ready.mjs", import.meta.url)), base,
], { stdio: "inherit" });
async function search(body, retried = false) {
  const r = await fetch(base + "/day/10/api/search", {
    method: "POST",
    signal: AbortSignal.timeout(15000),
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const raw = await r.text();
  // Concurrent local runs share a minute quota. Retry a read once, only
  // when the server provides an explicit, bounded delay.
  const delay = Number(r.headers.get("retry-after"));
  if (!retried && r.status === 429 && delay > 0 && delay <= 60) {
    console.log("River search rate limited. Retrying in " + delay + " seconds.");
    await new Promise(resolve => setTimeout(resolve, delay * 1000));
    return search(body, true);
  }
  assert.ok(r.ok || r.status === 400, "River search HTTP " + r.status + " " + raw.slice(0, 300));
  const data = JSON.parse(raw);
  if (r.ok) assert.ok(Array.isArray(data.items), "Missing river search items: " + raw.slice(0, 300));
  return { status: r.status, data };
}
// Single-field UI, scoped map permission, and grouped native-search pagination.
const documentResponse = await fetch(base + "/day/10/");
assert.match(
  documentResponse.headers.get("content-security-policy"),
  /frame-src https:\/\/www\.openstreetmap\.org\/export\/embed\.html/,
);
assert.match(documentResponse.headers.get("content-security-policy"), /img-src[^;]+https:\/\/tile\.openstreetmap\.org/);
for (const asset of ["endpoint-map.js", "vendor/leaflet/leaflet.js", "vendor/leaflet/leaflet.css"]) {
  const response = await fetch(base + "/day/10/" + asset);
  assert.equal(response.status, 200, asset);
  await response.arrayBuffer();
}
const documentHtml = await documentResponse.text();
assert.ok(!documentHtml.includes('id="country-query"'));
assert.ok(!documentHtml.includes('id="region-query"'));
assert.ok(documentHtml.includes('id="river-map"'));
const otherDay = await fetch(base + "/day/9/");
assert.ok(
  !otherDay.headers.get("content-security-policy").includes("frame-src"),
);
assert.ok(!otherDay.headers.get("content-security-policy").includes("tile.openstreetmap.org"));
await otherDay.arrayBuffer();
const firstSearch = await search({ q: "Rio Grande", group: true });
assert.equal(firstSearch.status, 200, JSON.stringify(firstSearch.data).slice(0, 300));
const rio = firstSearch.data;
assert.ok(rio.items.length, "Rio Grande returned no matches");
assert.equal(rio.items[0].id, "3532104");
assert.equal(rio.items[0].displayName, "Rio Grande / Río Bravo");
assert.ok(rio.items.some((r) => r.id !== "3532104" && /Grande/.test(r.name)));
const rioNext = (await search({ q: "Rio Grande", group: true, offset: 20 }))
  .data;
const firstIds = new Set(rio.items.flatMap((r) => r.records.map((s) => s.id)));
assert.ok(
  rioNext.items.every((r) => r.records.every((s) => !firstIds.has(s.id))),
);
assert.equal((await search({ q: "Rio Grande", group: "yes" })).status, 400);
console.log(
  "PASS: single-field river UI, scoped map frame policy, Rio Grande identity and grouped pagination.",
);
const consolidatedPlatte = (await search({ q: "South Platte", group: true }))
  .data;
const mainPlatte = consolidatedPlatte.items.filter(
  (r) => r.name === "South Platte River",
);
assert.equal(mainPlatte.length, 1);
assert.equal(mainPlatte[0].id, "5439679");
assert.equal(mainPlatte[0].geometry.status, "derived");
assert.ok(mainPlatte[0].geometry.upstreamLat < 40);
assert.ok(mainPlatte[0].geometry.downstreamLat > 41);
assert.deepEqual(mainPlatte[0].records.map((r) => r.id).sort(), [
  "5439679",
  "5699716",
]);
const colorados = (
  await search({ q: "Colorado River", group: true })
).data.items.filter((r) => r.name === "Colorado River");
assert.equal(colorados.length, 2);
assert.ok(colorados.some((r) => r.id === "4013157"));
assert.ok(
  colorados.some(
    (r) =>
      r.records.some((s) => s.id === "10172839") &&
      r.records.some((s) => s.id === "4682632"),
  ),
);
console.log(
  "PASS: full-directory identities consolidate South Platte and same-river Colorado sections, preserving distinct namesakes.",
);
const southChannels = (
  await search({ q: "South Channel Platte River", group: true })
).data;
assert.equal(southChannels.items.length, 1);
assert.equal(southChannels.items[0].id, "5075323");
assert.equal(southChannels.items[0].name, "Platte River");
assert.equal(southChannels.items[0].geometry.status, "unresolved");
assert.deepEqual(southChannels.items[0].records.map((r) => r.id).sort(), [
  "5073039",
  "5075323",
  "5079175",
  "5079177",
  "5079178",
]);
assert.ok(southChannels.items[0].overview);
assert.ok(!southChannels.items[0].geometry.upstreamLat);
console.log(
  "PASS: South Channel Platte search returns one parent river with five retained source records and an honest overview map.",
);
const westernColorado = (await search({q: "Colorado River", group: true})).data.items.find(r => r.id === "4013157");
assert.ok(westernColorado);
assert.equal(westernColorado.geometry.status, "unresolved");
const coloradoMap = riverMapView(westernColorado);
assert.equal(coloradoMap.endpoints.length, 2);
assert.ok(coloradoMap.endpoints.every(p => p.basis === "reported"));
assert.equal(coloradoMap.endpoints[0].lat, westernColorado.endpoint.sourceLat);
assert.equal(coloradoMap.endpoints[1].lon, westernColorado.endpoint.mouthLon);
console.log("PASS: Colorado reported endpoints reach the map despite unresolved continuous geometry.");
// General rules must work outside the Platte examples and in all three countries.
for (const [q, parent, children] of [
  ["East Channel Uinta River", "5783909", ["5774242", "5784514"]],
  ["Old Channel Yockanookany River", "4451874", ["4439634"]],
  ["Bayou Pierre", "4337061", ["4337060"]],
  ["Abitau River", "5881927", ["5881928"]],
  ["La Blanquita", "3483355", ["9904557"]],
  ["Rio Grande", "3532104", ["11279245"]],
  ["Pembina River", "5060896", ["6100820"]],
  ["Teslin River", "6163093", ["6163091"]],
  ["Thlewiaza River", "6165283", ["6165282"]],
  ["Old Channel Missouri River", "4398665", ["4401742"]],
  ["Middle Channel Saint Clair River", "5008126", ["5001874", "5003722"]],
]) {
  const result = (await search({ q, group: true })).data;
  const row = result.items.find((r) => r.id === parent);
  assert.ok(row, q + " parent result");
  assert.ok(
    children.every((id) => row.records.some((r) => r.id === id)),
    q + " retained children",
  );
  assert.ok(
    !result.items.some((r) => children.includes(r.id)),
    q + " no separate sections",
  );
  assert.equal(row.records[0].id, parent);
  if (q.includes("Channel"))
    assert.ok(row.records.some((r) => r.role === "Channel"));
}
console.log(
  "PASS: generalized Uinta channels, Yockanookany old channel, Bayou Pierre sections, and national identity coverage.",
);
const meta = await (await fetch(base + "/day/10/api/status")).json();
assert.ok(meta.records > 300000);
assert.equal(meta.imported, meta.records);
assert.equal(meta.ready, true);
assert.equal(
  meta.coverage.reduce((sum, c) => sum + c.included, 0),
  meta.records,
);
assert.equal(meta.endpoints.ready, true);
assert.equal(meta.geometry.ready, true);
assert.equal(meta.geometry.evaluated, meta.records);
assert.deepEqual(meta.coverage.map((c) => c.code).sort(), ["CA", "MX", "US"]);
assert.equal((await search({ country: "GB" })).status, 400);
assert.equal(meta.endpoints.evaluated, meta.records);
const starting = (await search({})).data;
assert.equal(starting.featured, true);
assert.equal(starting.hasMore, false);
assert.equal(starting.items.length, 20);
assert.equal(new Set(starting.items.map((r) => r.id)).size, 20);
assert.ok(
  starting.items.slice(0, 8).every((r) => r.countryCodes.includes("US")),
);
assert.ok(
  starting.items
    .slice(8, 12)
    .every((r) => r.countryCodes?.includes("CA") || r.countryCode === "CA"),
);
assert.ok(starting.items.some((r) => r.id === "5439679"));
assert.ok(
  starting.items.every((r) =>
    ["derived", "unresolved"].includes(r.geometry.status),
  ),
);
assert.ok(starting.items.slice(12).every((r) => r.countryCodes.includes("MX")));
const southPlatte = starting.items.find((r) => r.id === "5439679").endpoint;
assert.equal(southPlatte.authority, "USGS GNIS");
assert.equal(southPlatte.status, "both");
assert.equal(southPlatte.sourceLat, 39.0111036);
assert.equal(southPlatte.mouthLat, 39.2916567);
if (meta.geometry.national) {
  for (const progress of Object.values(meta.geometry.national))
    assert.equal(
      progress.completed,
      progress.expected,
      "National source inventory must be complete for final review",
    );
  const extent = starting.items.find((r) => r.id === "5439679").geometry;
  assert.equal(extent.status, "derived");
  assert.equal(extent.sourceName, "USGS NHDPlus HR");
  assert.match(extent.mouthEvidence, /confluence with North Platte River/);
  assert.ok(extent.upstreamLat > 39 && extent.upstreamLat < 39.03);
  assert.ok(extent.downstreamLat > 41.114 && extent.downstreamLat < 41.118);
  assert.ok(extent.downstreamLon > -100.683 && extent.downstreamLon < -100.677);
}

assert.ok(
  starting.items.every(
    (r) =>
      r.endpoint &&
      ["both", "sourceOnly", "mouthOnly", "unavailable"].includes(
        r.endpoint.status,
      ),
  ),
);
assert.ok(starting.items.every((r) => r.featuredGroup && !("searchName" in r)));
let result = await search({ q: "Ottaw", country: "CA" });
assert.equal(result.status, 200, JSON.stringify(result.data));
assert.ok(result.data.items.length);
assert.ok(
  result.data.items.every(
    (r) => r.countryCodes?.includes("CA") || r.countryCode === "CA",
  ),
);
assert.ok(result.data.items.some((r) => r.name.includes("Ottawa")));
assert.equal(result.data.engine, "Harper native full-text");
const ottawa = result.data.items.find((r) => r.name.includes("Ottawa"));
result = await search({
  q: "Ottawa",
  country: "CA",
  region: ottawa.regionCode,
});
assert.equal(result.status, 200);
assert.ok(result.data.items.every((r) => r.regionCode === ottawa.regionCode));
result = await search({ q: "Can", kind: "country" });
assert.equal(result.status, 200);
assert.ok(
  result.data.items.some(
    (r) => r.countryCodes?.includes("CA") || r.countryCode === "CA",
  ),
);
result = await search({ q: "Ont", kind: "region", country: "CA" });
assert.equal(result.status, 200);
assert.ok(result.data.items.some((r) => r.name === "Ontario"));
result = await search({ q: "Colr", mode: "fuzzy" });
assert.equal(result.status, 200);
assert.ok(result.data.items.length);
result = await search({ q: "zzzznonexistentriver" });
assert.equal(result.status, 200);
assert.deepEqual(result.data.items, []);
const majorFirst = (await search({ q: "Rio Grande", country: "MX" })).data;
const majorNext = (await search({ q: "Rio Grande", country: "MX", offset: 20 }))
  .data;
assert.ok(majorFirst.items.some((r) => r.id === "3532104"));
assert.ok(
  !majorNext.items.some((r) => majorFirst.items.some((x) => x.id === r.id)),
);
assert.match(majorFirst.message, /Familiar exact-name/);
const first = (await search({ country: "CA" })).data;
const second = (await search({ country: "CA", offset: 20 })).data;
assert.equal(first.items.length, 20);
assert.ok(!second.items.some((r) => first.items.some((x) => x.id === r.id)));
for (const body of [
  { q: "a" },
  { offset: 200 },
  { q: "abc", mode: "fuzzy" },
  { country: "CA", region: "US.CO" },
])
  assert.equal((await search(body)).status, 400);
for (const path of [
  "/AtlasRiver/",
  "/AtlasEndpoint/",
  "/AtlasGeometry/",
  "/day/10/lib/geometry.jsonl.gz",
  "/advent_day10/AtlasRiver/",
  "/advent_day10/AtlasEndpoint/",
  "/day/10/lib/rivers.jsonl.gz",
  "/day/10/lib/endpoints.jsonl.gz",
])
  assert.ok([403, 404].includes((await fetch(base + path)).status));
result = await search({ q: "Ott" });
assert.equal(result.status, 200);
assert.ok(result.data.items.length > 0 && result.data.items.length <= 20);
result = await search({ q: "South Platte River" });
assert.equal(result.status, 200);
assert.ok(result.data.items.some((r) => r.id === "5439679"));
const cityFixtures = JSON.parse(
  await readFile(new URL("./day10-city-fixtures.json", import.meta.url)),
);
const majorRiverAudit = [];
for (const fixture of cityFixtures) {
  const response = await search({ q: fixture.q, country: fixture.country });
  assert.equal(
    response.status,
    200,
    fixture.city + ": " + JSON.stringify(response.data),
  );
  const found = response.data.items.find((r) => r.id === fixture.id);
  if (found) {
    assert.ok(["derived", "unresolved"].includes(found.geometry.status));
    if (found.geometry.status === "unresolved")
      assert.equal(found.geometry.upstreamLat, undefined);
    else if (meta.geometry.national) {
      assert.ok(
        found.geometry.mouthEvidence,
        fixture.q + ": missing mouth evidence",
      );
      assert.ok(found.geometry.mouthSourceUrl?.startsWith("https://"));
    }
    if (meta.geometry.national && fixture.id === "5121521") {
      assert.equal(found.geometry.status, "derived");
      assert.match(found.geometry.mouthEvidence, /Official GNIS mouth/);
      assert.ok(
        found.geometry.downstreamLat > 40.69 &&
          found.geometry.downstreamLat < 40.7,
      );
      assert.ok(
        found.geometry.downstreamLon > -74.04 &&
          found.geometry.downstreamLon < -74.02,
      );
    }
    if (meta.geometry.national && ["5906848", "5957633"].includes(fixture.id)) {
      assert.equal(
        found.geometry.status,
        "derived",
        fixture.q + ": independently anchored coordinates",
      );
      assert.equal(found.geometry.reason, "national_anchored_points");
      assert.match(found.geometry.mouthEvidence, /Official CGNDB river mouth/);
      if (fixture.id === "5906848") {
        assert.ok(
          found.geometry.downstreamLat > 49.93 &&
            found.geometry.downstreamLat < 49.94,
        );
        assert.ok(
          found.geometry.downstreamLon > -111.7 &&
            found.geometry.downstreamLon < -111.68,
        );
      } else {
        assert.ok(
          found.geometry.downstreamLat > 49.11 &&
            found.geometry.downstreamLat < 49.13,
        );
        assert.ok(
          found.geometry.downstreamLon > -123.2 &&
            found.geometry.downstreamLon < -123.18,
        );
      }
    }
    if (meta.geometry.national && fixture.id === "4401696") {
      assert.equal(
        found.geometry.status,
        "derived",
        "Ohio River must have its official confluence mouth",
      );
      assert.ok(
        found.geometry.downstreamLat > 36.97 &&
          found.geometry.downstreamLat < 37,
      );
      assert.ok(
        found.geometry.downstreamLon > -89.15 &&
          found.geometry.downstreamLon < -89.11,
      );
    }
    if (meta.geometry.national && fixture.id === "5720196") {
      assert.equal(
        found.geometry.status,
        "unresolved",
        "A Columbia path starting at the border is incomplete",
      );
      assert.equal(found.geometry.reason, "national_border_proximity");
    }
    majorRiverAudit.push({
      ...fixture,
      geometry: found.geometry,
      reported: found.endpoint.status,
    });
  }
  assert.ok(
    response.data.items.some((r) => r.id === fixture.id),
    fixture.city +
      " / " +
      fixture.q +
      " missing: " +
      JSON.stringify(response.data.items.map((r) => [r.id, r.name])),
  );
}
await mkdir(new URL("../.harper/river-enrichment/", import.meta.url), { recursive: true });
await writeFile(
  new URL("../.harper/river-enrichment/major-river-qa.json", import.meta.url),
  JSON.stringify(majorRiverAudit, null, 2),
);
for (const q of ["South Platte", "South Platte River", "south platte river"]) {
  const response = await search({ q, country: "US", region: "US.CO" });
  assert.ok(
    response.data.items.some((r) => r.id === "5439679"),
    "Denver/Colorado regression: " + q,
  );
}
console.log(
  `PASS: ${cityFixtures.length} major-river lookup fixtures across North America, including Denver with Colorado filter.`,
);
const timings = [];
for (let i = 0; i < 30; i++) {
  const body = [
    { q: "Rio" },
    { q: "Ottaw", country: "CA" },
    { q: "River", country: "US" },
    { kind: "region", q: "New" },
    { q: "Lerma" },
  ][i % 5];
  const start = performance.now();
  const r = await search(body);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  timings.push({
    body,
    lookupMs: r.data.lookupMs,
    roundTripMs: Math.round((performance.now() - start) * 100) / 100,
    results: r.data.items.length,
  });
}
const percentile = (key, p) =>
  timings.map((t) => t[key]).sort((a, b) => a - b)[
    Math.ceil(timings.length * p) - 1
  ];
const report = {
  at: new Date().toISOString(),
  requests: timings.length,
  lookupMedianMs: percentile("lookupMs", 0.5),
  lookupP95Ms: percentile("lookupMs", 0.95),
  roundTripMedianMs: percentile("roundTripMs", 0.5),
  roundTripP95Ms: percentile("roundTripMs", 0.95),
  timings,
};
await writeFile(
  new URL("../.harper/day10-search-benchmark.json", import.meta.url),
  JSON.stringify(report, null, 2),
);
console.log(
  "PASS: full three-country dataset imported; native river/country/region autocomplete; exact filters; typo search; pagination; invalid input; private tables.",
);
console.log(JSON.stringify({ ...report, timings: undefined }, null, 2));
