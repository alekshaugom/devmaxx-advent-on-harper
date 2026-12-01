import test from 'node:test';
import assert from 'node:assert/strict';
import { validateLink, authorizeKey } from '../examples/day-01-url-shortener/lib/domain.js';
test('valid campaign URLs retain query parameters and normalize names', () => {
  assert.deepEqual(validateLink({campaign:'  Winter launch  ', destination:'https://example.com/?utm_source=linkedin'}), {campaign:'Winter launch',destination:'https://example.com/?utm_source=linkedin'});
});
test('unsafe schemes, embedded credentials and invalid campaigns are rejected', () => {
  for (const destination of ['javascript:alert(1)','data:text/html,hello','ftp://example.com','https://user:password@example.com','not a url']) assert.throws(() => validateLink({campaign:'Launch',destination}), {statusCode:400});
  for (const campaign of ['', 'a'.repeat(81), null]) assert.throws(() => validateLink({campaign,destination:'https://example.com'}), {statusCode:400});
});
test('creation fails closed without a configured key and rejects wrong keys', () => {
  assert.throws(() => authorizeKey('', ''), {statusCode:503});
  assert.throws(() => authorizeKey('a'.repeat(32), undefined), {statusCode:403});
  assert.throws(() => authorizeKey('a'.repeat(32), 'b'.repeat(32)), {statusCode:403});
  authorizeKey('a'.repeat(32), 'a'.repeat(32));
});
