import assert from 'node:assert/strict';
import { createReadStream } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { createGunzip } from 'node:zlib';
import { createInterface } from 'node:readline';
import { riverMapView } from '../examples/day-10-river-atlas/web/map-links.js';
const base = new URL('../examples/day-10-river-atlas/lib/', import.meta.url);
async function* rows(name) {
  for await (const line of createInterface({input: createReadStream(new URL(name+'.jsonl.gz', base)).pipe(createGunzip()), crlfDelay: Infinity}))
    if (line) yield JSON.parse(line);
}
const endpoints = new Map();
for await (const row of rows('endpoints')) endpoints.set(row.id, row);
const identities = JSON.parse(await readFile(new URL('river-identities.json', base)));
const groups = new Map(identities.groups.flatMap(g => g.members.map(id => [id, g])));
const report = {sourceRecordsChecked: 0, displayedEntriesChecked: 0, geometryPairs: 0, reportedPairs: 0, reportedSingleEndpoints: 0, noEndpointCoordinates: 0};
const valid = (lat, lon) => Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat)<=90 && Math.abs(lon)<=180;
for await (const geometry of rows('geometry')) {
  report.sourceRecordsChecked++;
  const group = groups.get(geometry.id);
  if (group && group.id !== geometry.id) continue;
  report.displayedEntriesChecked++;
  const g = group?.geometryOverride || geometry;
  const e = endpoints.get(geometry.id) || {};
  const row = {geometry:g, endpoint:e, overview:group?.overview, overviewBasis:group?.overviewBasis};
  const view = riverMapView(row);
  const points = view?.endpoints || [];
  const derived = g.status==='derived' && valid(g.upstreamLat,g.upstreamLon) && valid(g.downstreamLat,g.downstreamLon);
  const reported = ['both','mouthOnly','sourceOnly'].includes(e.status) ? ['source','mouth'].filter(k => valid(e[k+'Lat'],e[k+'Lon'])) : [];
  assert.equal(points.length, derived ? 2 : reported.length, geometry.id);
  if (derived) report.geometryPairs++;
  else if (points.length===2) report.reportedPairs++;
  else if (points.length===1) report.reportedSingleEndpoints++;
  else report.noEndpointCoordinates++;
  for (const p of points) {
    const prefix = derived ? p.role==='start'?'upstream':'downstream' : p.role==='start'?'source':'mouth';
    const source = derived ? g : e;
    assert.equal(p.lat,source[prefix+'Lat']); assert.equal(p.lon,source[prefix+'Lon']);
    assert.equal(p.basis,derived?'geometry':'reported');
  }
}
assert.equal(report.sourceRecordsChecked,identities.sourceRecords);
assert.equal(report.displayedEntriesChecked,identities.consolidatedEntries);
report.passed=true;
await writeFile(new URL('../.harper/river-national/map-marker-qa.json', import.meta.url),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report));
