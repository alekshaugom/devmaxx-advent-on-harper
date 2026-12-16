import assert from 'node:assert/strict';
const base = process.env.BASE_URL || 'https://2026.devmaxx-advent.harperfabric.com';
assert.ok(['https://2026.devmaxx-advent.harperfabric.com', 'http://localhost:10426'].includes(base));
let key;
async function call(path, body) {
  const response = await fetch(base + '/day/16/api/' + path, {
    method: body === undefined ? 'GET' : 'POST', cache: 'no-store',
    headers: { Origin: base, 'Content-Type': 'application/json', ...(key ? {'X-Workshop-Key': key} : {}) },
    body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(15000)
  });
  assert.equal(response.status, 200, path + ': ' + await response.clone().text());
  return response.json();
}
for (const path of ['/day/16/', '/day/16/scene.js', '/day/16/floor-controls.js', '/day/16/code.json', '/day/16/assets/social-preview-v1.png']) {
  const r = await fetch(base + path); assert.equal(r.status, 200, path);
}
key = (await call('start', {})).key;
const frames = [1,2].map(seq => ({ seq, at: Date.now() - 2000 + seq * 500,
  readings: ['cut','stitch','stuff','bearbox','mill','shape','assemble','toybox','wrap'].map(id => ({
    id, temperature: 30 + seq, queue: 0, speed: 100, produced: seq, rejects: 0, power: 1
  }))
}));
await call('ingest', {frames});
await call('ingest', {frames});
let state;
for (let attempt = 0; attempt < 30; attempt++) {
  state = await call('state');
  if (state.stored === 2) break;
  await new Promise(resolve => setTimeout(resolve, 1000));
}
assert.equal(state.accepted, 2); assert.equal(state.stored, 2); assert.equal(state.accounted, true);
assert.equal(state.raw.length, 2); assert.ok(state.retried >= 2);
const buckets = state.rollups.filter(r => r.resolution === 'minute');
assert.equal(buckets.reduce((n, r) => n + r.machines.cut.temperature.count, 0), 2);
assert.equal(buckets.reduce((n, r) => n + r.machines.cut.temperature.sum, 0), 63);
console.log('Day 16 live check passed: assets, ingestion, background processing, retry safety, raw readings and rollups.');
