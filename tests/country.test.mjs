import test from 'node:test';
import assert from 'node:assert/strict';
import { countryForAddress, countryForRequest, countryCounts } from '../examples/day-01-url-shortener/lib/country.js';
test('local country lookup supports IPv4, IPv6 and mapped IPv4', () => {
  assert.equal(countryForAddress('8.8.8.8'), 'US');
  assert.equal(countryForAddress('2001:4860:4860::8888'), 'CA');
  assert.equal(countryForAddress('::ffff:8.8.8.8'), 'US');
  for (const address of ['127.0.0.1', '10.1.2.3', '::1', 'invalid', '', undefined]) assert.equal(countryForAddress(address), null);
});
test('country uses transport address, not forged forwarding or country headers', () => {
  assert.equal(countryForRequest({ip:'127.0.0.1', headers:new Headers({'x-forwarded-for':'8.8.8.8','cf-ipcountry':'US'})}),null);
  assert.equal(countryForRequest({requestContext:{ip:'8.8.8.8'}}),'US');
});
test('country totals include unknown historical activity without inventing locations', () => {
  assert.deepEqual(countryCounts([{country:'US'},{country:'US'},{country:'DE'},{},{country:'bad'}]),[
    {country:'Unknown',clicks:2},{country:'US',clicks:2},{country:'DE',clicks:1}
  ]);
});
