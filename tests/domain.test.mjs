import test from 'node:test';
import assert from 'node:assert/strict';
import { allocateCode, shortPath, validateLink, consumeQuota } from '../examples/day-01-url-shortener/lib/domain.js';
test('valid campaign URLs retain query parameters and normalize names', () => {
  assert.deepEqual(validateLink({campaign:'  Winter launch  ', destination:'https://example.com/?utm_source=linkedin'}), {campaign:'Winter launch',destination:'https://example.com/?utm_source=linkedin'});
});
test('unsafe schemes, embedded credentials and invalid campaigns are rejected', () => {
  for (const destination of ['javascript:alert(1)','data:text/html,hello','ftp://example.com','https://user:password@example.com','not a url']) assert.throws(() => validateLink({campaign:'Launch',destination}), {statusCode:400});
  for (const campaign of ['', 'a'.repeat(81), null]) assert.throws(() => validateLink({campaign,destination:'https://example.com'}), {statusCode:400});
});
test('quota enforces each shared window and expires at the boundary', () => {
  const now = 3600000 + 120000 + 20000;
  assert.equal(consumeQuota({}, now).allowed, true);
  for (const [name, duration, limit] of [['minute',60000,120],['hour',3600000,2000],['day',86400000,10000]]) {
    const start = Math.floor(now / duration) * duration;
    const record = {[name+'Start']:start,[name+'Count']:limit};
    const blocked = consumeQuota(record,now);
    assert.equal(blocked.allowed,false);
    assert.equal(blocked.retryAfter,Math.ceil((start+duration-now)/1000));
    assert.equal(consumeQuota(record,start+duration).allowed,true);
  }
});
test('quota admits exactly 120 sequential requests without mutating rejected state', () => {
  let state = {};
  for(let i=0;i<120;i++) {const result=consumeQuota(state,1000);assert.equal(result.allowed,true);state=result.next;}
  const snapshot = structuredClone(state);
  assert.equal(consumeQuota(state,1000).allowed,false);
  assert.deepEqual(state,snapshot);
});

test('short codes retry collisions and reserved routes without overwriting links', async () => {
  const codes = ['metrics', 'Taken12', 'New1234'];
  assert.equal(await allocateCode(async id => id === 'Taken12', () => codes.shift()), 'New1234');
  await assert.rejects(allocateCode(async () => true, () => 'Taken12'), {statusCode:503});
  assert.equal(shortPath('New1234'), '/New1234');
  assert.equal(shortPath('a'.repeat(22)), '/day/1/r/' + 'a'.repeat(22));
});

test('reviewed picks permit exact destinations without opening hosts or query redirects', () => {
  assert.equal(validateLink({campaign:"Alex's picks: Iowa",destination:'https://www.traveliowa.com/'}).destination,'https://www.traveliowa.com/');
  for (const destination of ['https://www.traveliowa.com/?redirect=https://evil.test','https://www.traveliowa.com/unreviewed','https://www.traveliowa.com.evil.test/','http://www.traveliowa.com/','https://user:pass@www.traveliowa.com/']) assert.throws(()=>validateLink({campaign:'Blocked',destination}),{statusCode:400});
});
