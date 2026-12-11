import { Resource, databases, transaction, logger } from "harper";
import { readFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
import { validate, queryFor, fold } from "./lib/search.js";
import { importEndpoints } from "./lib/import-endpoints.js";
import { groupRivers } from "./lib/group-rivers.js";
import { importPilot } from "./lib/import.js";
const {
  AtlasRiver: River,
  AtlasPlace: Place,
  AtlasImport: State,
  AtlasEndpoint: Endpoint,
  AtlasGeometry: Geometry,
} = databases.advent_day10;
const dataset = JSON.parse(
  readFileSync(new URL("./lib/dataset.json", import.meta.url)),
);
const places = JSON.parse(
  readFileSync(new URL("./lib/places.json", import.meta.url)),
);
const featured = JSON.parse(
  readFileSync(new URL("./lib/featured.json", import.meta.url)),
);
const majorNames = JSON.parse(
  readFileSync(new URL("./lib/major-rivers.json", import.meta.url)),
).map((row) => ({ id: row.id, names: new Set(row.names.map(fold)) }));
const endpointManifest = JSON.parse(
  readFileSync(new URL("./lib/endpoint-coverage.json", import.meta.url)),
);
const geometryManifest = JSON.parse(
  readFileSync(new URL("./lib/geometry-coverage.json", import.meta.url)),
);
const identities = JSON.parse(
  readFileSync(new URL("./lib/river-identities.json", import.meta.url)),
);
if (
  identities.datasetVersion !== dataset.version ||
  identities.geometryVersion !== geometryManifest.version
)
  throw Error("Rebuild river identities for this dataset.");
const unresolvedIdentityIds = new Set(identities.unresolvedIdentityIds || []);
const identityByRecord = new Map(
  identities.groups.flatMap((group) => group.members.map((id) => [id, group])),
);
async function consolidate(rows) {
  // Expand identity members before grouping: aliases or pagination must not hide a fuller extent.
  const expanded = new Map(rows.map((row) => [row.id, row]));
  const fields = queryFor({ kind: "river", offset: 0 }).select;
  const needed = new Set(
    rows.flatMap((row) => identityByRecord.get(row.id)?.members || []),
  );
  for (const id of needed) {
    if (expanded.has(id)) continue;
    const row = await River.get(id);
    if (row)
      expanded.set(
        id,
        Object.fromEntries(fields.map((key) => [key, row[key]])),
      );
  }
  return groupRivers(
    (await attachEndpoints([...expanded.values()])).map((row) => ({
      ...row,
      identityUnresolved: unresolvedIdentityIds.has(row.id),
      identityUnresolvedReasons:
        identities.unresolvedIdentityReasons?.[row.id] || [],
    })),
    identityByRecord,
  );
}
async function geometryReady() {
  const state = await State.get("geometry");
  return Boolean(
    state?.ready &&
    state.version === geometryManifest.version &&
    geometryManifest.datasetVersion === dataset.version,
  );
}
// Release archives explicitly enable checkpointed bootstrap; local previews remain opt-in.
const releaseFile = new URL("./lib/release.json", import.meta.url);
let release = null;
try { release = JSON.parse(readFileSync(releaseFile)); }
catch (error) { if (error.code !== "ENOENT") throw error; }
const bootstrapStatus = { enabled: Boolean(release?.bootstrap), phase: "idle" };
if (release?.bootstrap) {
  if (release.datasetVersion !== dataset.version || release.geometryVersion !== geometryManifest.version)
    throw Error("Release bootstrap versions do not match.");
  const bootstrap = async () => {
    try {
      bootstrapStatus.phase = "rivers";
      delete bootstrapStatus.errorCode;
      logger.info("Day 10 bootstrap: importing river directory");
      await importPilot({ River, Place, State, transaction }, dataset, places);
      bootstrapStatus.phase = "endpoints";
      logger.info("Day 10 bootstrap: importing reported endpoints");
      await importEndpoints({ Endpoint, State, transaction }, endpointManifest);
      bootstrapStatus.phase = "geometry";
      logger.info("Day 10 bootstrap: importing national geometry");
      await importEndpoints({ Endpoint: Geometry, State, transaction }, geometryManifest, {stateKey: "geometry", filename: "geometry.jsonl.gz"});
      bootstrapStatus.phase = "ready";
      logger.info("Day 10 release data ready.");
    } catch (error) {
      bootstrapStatus.errorCode = "import_retry";
      logger.error("Day 10 release bootstrap: " + (error.stack || error.message));
      setTimeout(bootstrap, 30000).unref();
    }
  };
  setTimeout(bootstrap, 2000).unref();
}
if (process.env.DAY10_GEOMETRY_IMPORT === "1")
  setTimeout(
    () =>
      importEndpoints(
        { Endpoint: Geometry, State, transaction },
        geometryManifest,
        { stateKey: "geometry", filename: "geometry.jsonl.gz" },
      ).catch((error) => console.error("Day 10 geometry:", error.message)),
    2000,
  ).unref();
if (process.env.DAY10_ENDPOINT_IMPORT === "1") {
  setTimeout(
    () =>
      importEndpoints({ Endpoint, State, transaction }, endpointManifest).catch(
        (error) => console.error("Day 10 endpoints:", error.message),
      ),
    2000,
  ).unref();
}
async function endpointsReady() {
  const progress = await State.get("endpoints");
  return Boolean(
    progress?.ready &&
    progress.version === endpointManifest.version &&
    endpointManifest.datasetVersion === dataset.version,
  );
}
async function attachEndpoints(rows) {
  const ready = await endpointsReady();
  const geoReady = await geometryReady();
  return Promise.all(
    rows.map(async (row) => ({
      ...row,
      geometry: geoReady
        ? (await Geometry.get(row.id)) || {
            status: "unresolved",
            reason: "missing_audit",
          }
        : { status: "loading" },
      endpoint: ready
        ? (await Endpoint.get(row.id)) || { status: "unavailable" }
        : { status: "loading" },
    })),
  );
}
const json = (data) => ({ data, headers: { "Cache-Control": "no-store" } });
if (process.env.DAY10_IMPORT === "1") {
  setTimeout(
    () =>
      importPilot({ River, Place, State, transaction }, dataset, places).catch(
        (error) => console.error("Day 10 import:", error.message),
      ),
    2000,
  ).unref();
}
export class AtlasStatus extends Resource {
  static path = "/day/10/api/status";
  allowRead() {
    return true;
  }
  async get() {
    const progress = await State.get("pilot");
    return json({
      ...dataset,
      consolidatedEntries: identities.consolidatedEntries,
      mergedGroups: identities.mergedGroups,
      identityAudit: identities.audit,
      bootstrap: bootstrapStatus,
      imported: progress?.count || 0,
      ready: Boolean(progress?.ready && progress.version === dataset.version),
      importedAt: progress?.importedAt || null,
      endpoints: { ...endpointManifest, ready: await endpointsReady() },
      geometry: { ...geometryManifest, ready: await geometryReady() },
    });
  }
}
// Public reads use fixed projections and bounded queries; raw tables and mutations stay private.
export class AtlasSearch extends Resource {
  static path = "/day/10/api/search";
  allowCreate() {
    return true;
  }
  async post(body) {
    const input = validate(await body);
    const grouped = input.kind === "river" && input.group;
    const groupOffset = input.offset;
    if (grouped) input.offset = 0;
    const state = await State.get("pilot");
    if (!state?.ready || state.version !== dataset.version)
      throw Object.assign(
        new Error("The river pilot is loading. Please try again shortly."),
        { statusCode: 503 },
      );
    if (
      input.kind === "river" &&
      !input.q &&
      !input.country &&
      !input.region &&
      input.offset === 0
    ) {
      const start = performance.now();
      const items = [];
      const fields = queryFor(input).select;
      for (const group of featured) {
        for (const id of group.ids) {
          const record = await River.get(id);
          if (!record)
            throw Object.assign(
              new Error("The starting rivers are temporarily unavailable."),
              { statusCode: 503 },
            );
          items.push({
            ...Object.fromEntries(fields.map((key) => [key, record[key]])),
            featuredGroup: group.label,
          });
        }
      }
      const lookupMs = Math.round((performance.now() - start) * 100) / 100;
      return json({
        items: grouped
          ? await consolidate(items)
          : await attachEndpoints(items),
        featured: true,
        hasMore: false,
        offset: 0,
        query: "",
        mode: input.mode,
        lookupMs,
        version: dataset.version,
        engine: "Harper curated record lookup",
        message:
          "Handpicked starting points, not a popularity ranking. Choose a river to open its map.",
      });
    }
    const table = input.kind === "river" ? River : Place;
    const start = performance.now();
    const limit = grouped ? 201 : input.kind === "river" ? 21 : 9;
    let message;
    async function runQuery(query) {
      const found = [];
      try {
        for await (const row of table.search(query)) found.push(row);
      } catch (error) {
        if (
          input.mode !== "prefix" ||
          !/prefix.*too broad/i.test(error.message)
        )
          throw error;
        found.length = 0;
        query.conditions[0].comparator = "matches";
        for await (const row of table.search(query)) found.push(row);
        message =
          "Showing complete-word matches. Type more letters to narrow autocomplete.";
      }
      return found;
    }
    // Familiar exact names get an explicit, bounded preference. Both branches
    // still use Harper native full-text and identical geographic predicates.
    // Excluding these IDs from the ordinary stream keeps pagination duplicate-free.
    const preferredIds =
      input.kind === "river" && input.q && input.mode === "prefix"
        ? majorNames
            .filter((row) => row.names.has(input.q))
            .map((row) => row.id)
        : [];
    let preferred = [];
    if (preferredIds.length) {
      const preferredQuery = queryFor(
        { ...input, offset: 0 },
        preferredIds.length,
      );
      preferredQuery.conditions.push({
        attribute: "id",
        comparator: "in",
        value: preferredIds,
      });
      preferred = await runQuery(preferredQuery);
    }
    preferred.sort(
      (a, b) =>
        Number(fold(b.name) === input.q) - Number(fold(a.name) === input.q),
    );
    const rows = preferred.slice(input.offset, input.offset + limit);
    if (rows.length < limit) {
      const ordinary = queryFor(
        { ...input, offset: Math.max(0, input.offset - preferred.length) },
        limit - rows.length,
      );
      if (preferredIds.length)
        ordinary.conditions.push({
          attribute: "id",
          comparator: "not_in",
          value: preferredIds,
        });
      rows.push(...(await runQuery(ordinary)));
    }
    if (preferred.length)
      message =
        "Familiar exact-name matches appear first, followed by Harper text relevance. Geographic filters still apply.";
    if (grouped) {
      const items = await consolidate(rows.slice(0, 200));
      return json({
        items: items.slice(groupOffset, groupOffset + 20),
        hasMore: items.length > groupOffset + 20,
        offset: groupOffset,
        query: input.q,
        mode: input.mode,
        lookupMs: Math.round((performance.now() - start) * 100) / 100,
        version: dataset.version,
        engine: input.q ? "Harper native full-text" : "Harper indexed browse",
        message:
          rows.length > 200
            ? "Showing the strongest 200 source matches, grouped where supported. Type a more specific name to explore further."
            : "Choose a river to open its map. Different rivers with the same name remain separate.",
      });
    }
    const pageSize = limit - 1;
    const lookupMs = Math.round((performance.now() - start) * 100) / 100;
    return json({
      items:
        input.kind === "river"
          ? await attachEndpoints(rows.slice(0, pageSize))
          : rows.slice(0, pageSize),
      message,
      hasMore: rows.length > pageSize,
      offset: input.offset,
      query: input.q,
      mode: input.mode,
      lookupMs,
      version: dataset.version,
      engine: input.q ? "Harper native full-text" : "Harper indexed browse",
    });
  }
}
