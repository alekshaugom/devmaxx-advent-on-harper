import assert from 'node:assert/strict';
import { unpack } from '../examples/day-11-snowflake-factory/lib/generator.js';
const hosts = [
  ['1ir-us-central1-a-1.2026.devmaxx-advent.harperfabric.com', [96,97,98]],
  ['4hw-us-west4-a-1.2026.devmaxx-advent.harperfabric.com', [99,100,101]],
];
const results = await Promise.all(hosts.map(async ([host, workers]) => {
  const response = await fetch(`https://${host}/day/11/api/generate`, {
    method:'POST', headers:{'Content-Type':'application/json'},
    body:JSON.stringify({worker:'all',count:128}), signal:AbortSignal.timeout(30000),
  });
  const value = await response.json();
  assert.equal(response.status, 200, JSON.stringify(value));
  assert.deepEqual(value.batches.map(b=>b.worker), workers);
  assert.equal(value.total,384);
  for (const batch of value.batches) for (const [sequence,id] of batch.ids.entries()) {
    assert.equal(unpack(id).worker,batch.worker);
    assert.equal(unpack(id).sequence,sequence);
  }
  const recent = await fetch(`https://${host}/day/11/api/recent`, {signal:AbortSignal.timeout(30000)});
  assert.equal(recent.status,200);
  assert.equal((await recent.json()).ids.length,36);
  return value.batches.flatMap(b=>b.ids);
}));
assert.equal(new Set(results.flat()).size,768);
console.log('PASS: both live nodes issued 768 distinct IDs, correct exclusive worker fields, and persisted recent specimens.');
