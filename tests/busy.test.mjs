import test from 'node:test';
import assert from 'node:assert/strict';
import {createLimiter, securityHeaders} from '../hub/security.js';
import {busyResponse,busyDetails} from '../hub/busy.js';
test('limit details identify the connection or shared budget and exact reset',()=>{
 const admit=createLimiter({clientLimit:1,totalLimit:2});
 assert.equal(admit('a',59000),true); assert.equal(admit('a',59000),false);
 assert.equal(admit.rejection.reason,'connection'); assert.equal(admit.rejection.limit,1); assert.equal(admit.rejection.resetAt,60000); assert.equal(admit.rejection.retryAfter,1);
 assert.equal(admit('b',59000),true); assert.equal(admit('c',59000),false); assert.equal(admit.rejection.reason,'server');
 assert.equal(admit('a',60000),true); assert.equal(admit.rejection,null);
});
test('navigation gets a self-contained branded page, APIs keep JSON and Retry-After',()=>{
 const details=busyDetails('connection',120,60000,10000);
 const html=busyResponse({method:'GET',headers:new Headers({accept:'text/html'})},details,securityHeaders);
 assert.equal(html.status,429);assert.equal(html.headers['Retry-After'],'50');assert.match(html.body,/120 requests/);assert.match(html.body,/00:01:00 UTC/);assert.match(html.body,/http-equiv="refresh" content="60"/);assert.match(html.body,/<svg/);assert.doesNotMatch(html.body,/src=/);assert.match(html.headers['Content-Security-Policy'],/script-src 'self' 'sha256-/);assert.doesNotMatch(html.headers['Content-Security-Policy'],/script-src[^;]*unsafe-inline/);
 const api=busyResponse({method:'GET',headers:new Headers({accept:'application/json'})},details,securityHeaders);
 assert.equal(api.headers['Content-Type'],'application/json');assert.equal(JSON.parse(api.body).resetAt,60000);assert.equal(api.headers['X-Frame-Options'],'DENY');
 const post=busyResponse({method:'POST',headers:new Headers({accept:'text/html'})},details,securityHeaders);assert.equal(post.headers['Content-Type'],'application/json');
});
test('concurrency capacity uses a next check, not a false fixed-window promise',()=>{
 const r=busyResponse({method:'GET',headers:new Headers({accept:'text/html'})},busyDetails('capacity',64,60000,10000),securityHeaders);
 assert.match(r.body,/NEXT CHECK/);assert.match(r.body,/64 requests at once/);assert.doesNotMatch(r.body,/WINDOW RESETS/);
});
