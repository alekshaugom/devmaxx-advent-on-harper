// Only an update to the existing two-node cluster can omit the bootstrap files.
// Keep the complete directory for release validation and fresh installations.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

export function matchesRiverData(status, expected) {
  return status.imported === expected.dataset.records &&
    [[status, expected.dataset], [status.endpoints, expected.endpoints],
     [status.geometry, expected.geometry]].every(([actual, manifest]) =>
      actual?.ready === true && actual.version === manifest.version &&
      actual.records === manifest.records);
}

export async function riverArchiveExclusions(dest) {
  const dir = 'days/10/lib';
  const read = async name => JSON.parse(await readFile(join(dest, dir, name + '.json'), 'utf8'));
  const expected = {
    dataset: await read('dataset'),
    endpoints: await read('endpoint-coverage'),
    geometry: await read('geometry-coverage'),
  };
  for (const node of ['1ir-us-central1-a-1', '4hw-us-west4-a-1']) {
    const response = await fetch('https://' + node + '.2026.devmaxx-advent.harperfabric.com/day/10/api/status',
      { redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw Error('Cannot check Day 10 import on ' + node);
    if (!matchesRiverData(await response.json(), expected)) return [];
  }
  console.log('Day 10: imports verified on both nodes. Omitting duplicate datasets and the bootstrap trigger from the update archive.');
  return ['release.json', 'geometry.jsonl.gz', 'rivers.jsonl.gz', 'endpoints.jsonl.gz']
    .map(name => '--exclude=./' + dir + '/' + name);
}
