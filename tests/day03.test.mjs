import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {validate} from '../hub/day03-input.js';
import {installSecurity,requestClass,boundedBody} from '../hub/security.js';
import {Readable} from 'node:stream';
test('Day 3 accepts only bounded settings and sandbox page keys',async()=>{
 assert.deepEqual(validate({},'session'),{ttl:10,delay:0});
 for(const body of [{ttl:0},{delay:-1},{delay:999999},null,[]])assert.throws(()=>validate(body,'session'),{statusCode:400});
 for(const active of ['push-update','push-invalidate'])assert.deepEqual(validate({active},'session'),{ttl:10,delay:0,active});
 assert.throws(()=>validate({active:'unknown'},'session'),{statusCode:400});
 const session='a'.repeat(48);
 assert.deepEqual(validate({session,page:'camera',mode:'ttl',origin:'https://evil.test'},'request'),{session,page:'camera',mode:'ttl'});
 for(const body of [{session,page:'../../other',mode:'ttl'},{session,page:'camera',mode:'other'},{session:'x',page:'camera',mode:'ttl'}])assert.throws(()=>validate(body,'request'),{statusCode:400});
 assert.equal(await readFile(new URL('../hub/day03-input.js',import.meta.url),'utf8'),await readFile(new URL('../examples/day-03-caching/lib/input.js',import.meta.url),'utf8'));
});
test('Day 3 routes sanitize input and keep read/traffic pools distinct',async()=>{
 let handler;installSecurity({http(fn){handler=fn;}});
 const request={pathname:'/day/3/api/session',method:'POST',ip:'day3-test',headers:new Headers({'content-type':'application/json'}),body:Readable.from([JSON.stringify({ttl:30,delay:800,unexpected:'drop'})])};
 const response=await handler(request,async req=>({body:(await boundedBody(req.body)).toString()}));assert.deepEqual(JSON.parse(response.body),{ttl:30,delay:800});
 assert.equal(requestClass({pathname:'/day/3/api/request',method:'POST'}),'demo');
 assert.equal(requestClass({pathname:'/day/3/api/state',method:'POST'}),'read');
 assert.equal(requestClass({pathname:'/day/3/app.js',method:'GET'}),'static');
});
