import test from "node:test";
import assert from "node:assert/strict";
import {
  validate,
  queryFor,
  fold,
} from "../examples/day-10-river-atlas/lib/search.js";
test("river search folds accents without altering display data", () => {
  assert.equal(fold("  Rivière  São  "), "riviere sao");
  assert.equal(validate({ q: "São" }).q, "sao");
});
test("river search rejects unbounded and contradictory input", () => {
  for (const input of [
    { country: "GB" },
    { region: "DE.05" },
    { q: "x".repeat(81) },
    { q: "a" },
    { q: "abc", mode: "fuzzy" },
    { country: "CA", region: "US.CO" },
    { offset: 200 },
    { offset: -1 },
    { offset: 1 },
    { kind: "admin" },
    { q: { $gt: "" } },
    { country: "CA OR true" },
    { q: "a\nb" },
  ])
    assert.throws(() => validate(input), { statusCode: 400 });
});

test("geometry audit accounts for every record and withholds unresolved coordinates", async () => {
  const { readFile } = await import("node:fs/promises");
  const { gunzipSync } = await import("node:zlib");
  const base = new URL("../examples/day-10-river-atlas/lib/", import.meta.url);
  const manifest = JSON.parse(
    await readFile(new URL("geometry-coverage.json", base)),
  );
  const dataset = JSON.parse(await readFile(new URL("dataset.json", base)));
  const rows = gunzipSync(await readFile(new URL("geometry.jsonl.gz", base)))
    .toString()
    .trim()
    .split("\n")
    .map(JSON.parse);
  assert.equal(manifest.datasetVersion, dataset.version);
  assert.equal(manifest.evaluated, dataset.records);
  assert.equal(rows.length, dataset.records);
  assert.equal(new Set(rows.map((r) => r.id)).size, rows.length);
  assert.equal(
    Object.values(manifest.reasons).reduce((a, b) => a + b, 0),
    rows.length,
  );
  let derived = 0;
  for (const r of rows) {
    assert.ok(["derived", "unresolved"].includes(r.status));
    if (r.status === "derived") {
      derived++;
      assert.ok(
        [
          "mapped_extent",
          "national_named_extent",
          "national_anchored_points",
        ].includes(r.reason),
      );
      assert.ok(r.sourceUrl.startsWith("https://"));
      if (manifest.national) {
        assert.ok(r.mouthEvidence?.length > 10);
        assert.ok(r.mouthSourceUrl?.startsWith("https://"));
        assert.notEqual(r.mouthEvidence, "USGS directed network terminus");
      }
      if (
        ["national_named_extent", "national_anchored_points"].includes(r.reason)
      ) {
        assert.ok(
          [
            "USGS NHDPlus HR",
            "Natural Resources Canada NHN",
            "INEGI named watercourses and flow network",
          ].includes(r.sourceName),
        );
        assert.match(r.geometryId, /^(US|CA|MX):/);
        assert.match(
          r.method,
          /Directed primary named channel|Direction supported by at least two|Approximate upstream point on the same NHN/,
        );
      }
      for (const prefix of ["upstream", "downstream"]) {
        assert.ok(
          Number.isFinite(r[prefix + "Lat"]) &&
            Math.abs(r[prefix + "Lat"]) <= 90,
        );
        assert.ok(
          Number.isFinite(r[prefix + "Lon"]) &&
            Math.abs(r[prefix + "Lon"]) <= 180,
        );
      }
    } else {
      for (const key of [
        "upstreamLat",
        "upstreamLon",
        "downstreamLat",
        "downstreamLon",
      ])
        assert.equal(r[key], undefined);
    }
  }
  assert.equal(
    derived,
    Object.values(manifest.coverage).reduce((n, c) => n + (c.derived || 0), 0),
  );
});
test("native prefix queries retain exact geographic filters and bounded projection", () => {
  const q = queryFor(
    validate({ q: "Ott", country: "CA", region: "CA.08" }),
    21,
  );
  assert.equal(q.limit, 21);
  assert.deepEqual(
    q.conditions.map((x) => x.attribute),
    ["riverSearch", "inCA", "regionCode"],
  );
  assert.equal(q.conditions[0].comparator, "matches_prefix");
  assert.ok(q.select.includes("$score"));
  assert.ok(!q.select.includes("searchName"));
});
test("fuzzy queries use native comparator; geographic suggestions have their own native index", () => {
  assert.equal(
    queryFor(validate({ q: "Ottwa", mode: "fuzzy" })).conditions[0].comparator,
    "matches_fuzzy_prefix",
  );
  assert.deepEqual(
    queryFor(
      validate({ q: "Ont", kind: "region", country: "CA" }),
    ).conditions.map((x) => x.attribute),
    ["placeSearch", "countryCode", "kind"],
  );
});
test("empty browsing omits full-text predicates", () => {
  assert.deepEqual(queryFor(validate({ country: "CA" })).conditions, [
    { attribute: "inCA", comparator: "equals", value: true },
  ]);
});

test("full country dataset contains unique source IDs and reconciled geographic counts", async () => {
  const { readFile } = await import("node:fs/promises");
  const { gunzipSync } = await import("node:zlib");
  const base = new URL("../examples/day-10-river-atlas/lib/", import.meta.url);
  const rows = gunzipSync(await readFile(new URL("rivers.jsonl.gz", base)))
    .toString()
    .trim()
    .split("\n")
    .map(JSON.parse);
  const meta = JSON.parse(await readFile(new URL("dataset.json", base)));
  const places = JSON.parse(await readFile(new URL("places.json", base)));
  assert.ok(rows.length > 300000);
  assert.equal(rows.length, meta.records);
  assert.deepEqual(meta.coverage.map((c) => c.code).sort(), ["CA", "MX", "US"]);
  assert.ok(
    rows.every(
      (r) =>
        r.countryCodes.length &&
        r.countryCodes.every((c) => ["US", "CA", "MX"].includes(c)),
    ),
  );
  assert.equal(new Set(rows.map((r) => r.id)).size, meta.records);
  for (const country of meta.coverage)
    assert.equal(country.included, country.available);
  assert.equal(
    meta.coverage.reduce((n, c) => n + c.included, 0),
    meta.records,
  );
  for (const place of places) {
    assert.equal(
      rows.filter((r) =>
        place.kind === "country"
          ? r.countryCodes.includes(place.countryCode)
          : r.regionCode === place.regionCode,
      ).length,
      place.count,
    );
  }
});

test("endpoint enrichment covers the whole directory without fabricating missing coordinates", async () => {
  const { readFile } = await import("node:fs/promises");
  const { gunzipSync } = await import("node:zlib");
  const base = new URL("../examples/day-10-river-atlas/lib/", import.meta.url);
  const manifest = JSON.parse(
    await readFile(new URL("endpoint-coverage.json", base)),
  );
  const rivers = gunzipSync(await readFile(new URL("rivers.jsonl.gz", base)))
    .toString()
    .trim()
    .split("\n")
    .map(JSON.parse);
  const byId = new Map(rivers.map((r) => [r.id, r]));
  const endpoints = gunzipSync(
    await readFile(new URL("endpoints.jsonl.gz", base)),
  )
    .toString()
    .trim()
    .split("\n")
    .map(JSON.parse);
  assert.equal(manifest.evaluated, rivers.length);
  assert.equal(endpoints.length, manifest.records);
  assert.equal(new Set(endpoints.map((r) => r.id)).size, endpoints.length);
  const counts = {};
  for (const r of endpoints) {
    assert.ok(byId.has(r.id));
    const country = byId.get(r.id).countryCode;
    (counts[country] ||= {})[r.status] =
      ((counts[country] || {})[r.status] || 0) + 1;
    let available = 0;
    for (const kind of ["source", "mouth"]) {
      if (r[kind + "Lat"] === undefined) {
        assert.equal(r[kind + "Lon"], undefined);
        continue;
      }
      const lat = r[kind + "Lat"],
        lon = r[kind + "Lon"];
      available++;
      assert.ok(
        Number.isFinite(lat) &&
          Math.abs(lat) <= 90 &&
          Number.isFinite(lon) &&
          Math.abs(lon) <= 180,
      );
      assert.ok(lat !== 0 || lon !== 0);
    }
    assert.ok(available > 0);
    assert.equal(r.status === "both", available === 2);
    if (r.authority === "USGS GNIS") {
      assert.equal(country, "US");
      assert.equal(r.datum, "NAD83");
      assert.ok(r.matchDistanceM <= 50);
      assert.equal(
        r.sourceUrl,
        "https://edits.nationalmap.gov/apps/gaz-domestic/public/search/names/" +
          r.authorityId,
      );
    } else {
      assert.equal(r.authority, "Wikidata");
      assert.match(r.sourceUrl, /^https:\/\/www.wikidata.org\/entity\/Q\d+$/);
    }
  }
  for (const [country, c] of Object.entries(manifest.coverage)) {
    assert.equal(
      c.total,
      (c.both || 0) +
        (c.sourceOnly || 0) +
        (c.mouthOnly || 0) +
        (c.unavailable || 0),
    );
    for (const status of ["both", "sourceOnly", "mouthOnly"])
      assert.equal(c[status] || 0, counts[country]?.[status] || 0);
  }
});
