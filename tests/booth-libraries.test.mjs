import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { loadLibraries } from '../examples/day-12-premiere/lib/encoder-libraries.js';

test('booth workers share verified libraries, recover damaged files and reject bad archives', async t => {
  const dir = await mkdtemp(join(tmpdir(),'advent-encoder-'));
  t.after(() => rm(dir, { recursive:true, force:true }));
  assert.equal(await loadLibraries(dir,dir),dir);
  const name='libtest.so.1', data=Buffer.from('example');
  const sha256=createHash('sha256').update(data).digest('hex');
  await writeFile(join(dir,'libraries.json'),JSON.stringify([{name,size:data.length,sha256}]));
  await writeFile(join(dir,name+'.gz'),gzipSync(data));
  const [a,b]=await Promise.all([loadLibraries(dir,dir),loadLibraries(dir,dir)]);
  assert.equal(a,b);
  const path=join(a,name);
  assert.deepEqual(await readFile(path),data);
  await writeFile(path,'changed');
  await loadLibraries(dir,dir);
  assert.deepEqual(await readFile(path),data);
  await rm(path);
  await writeFile(join(dir,name+'.gz'),gzipSync('invalid'));
  await assert.rejects(loadLibraries(dir,dir),/checksum/);
  await assert.rejects(readFile(path),{code:'ENOENT'});
});
