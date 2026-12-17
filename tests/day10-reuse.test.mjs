import test from 'node:test';
import assert from 'node:assert/strict';
import { matchesRiverData } from '../scripts/day10-reuse-data.mjs';

test('only reuse complete matching river imports', () => {
  const item = version => ({version, records: 12, ready: true});
  const manifests = {dataset: item('r'), endpoints: item('e'), geometry: item('g')};
  const current = {...manifests.dataset, imported: 12, endpoints: item('e'), geometry: item('g')};
  assert.ok(matchesRiverData(current, manifests));
  for (const mismatch of [{ready:false}, {imported:11}, {version:'old'}, {endpoints:null},
    {geometry:item('old')}, {endpoints:{...item('e'),records:11}}, {geometry:{...item('g'),ready:false}}])
    assert.equal(matchesRiverData({...current,...mismatch}, manifests),false);
});
