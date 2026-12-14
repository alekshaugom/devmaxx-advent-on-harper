import test from 'node:test';
import assert from 'node:assert/strict';
import { boothNode, boothHost, boothOrigin, forwardBooth, BOOTH_PRIMARY, BOOTH_SECONDARY } from '../examples/day-12-premiere/lib/booth-routing.js';
test('booth has one explicit writer and refuses unknown hosts',()=>{
 assert.equal(boothNode(BOOTH_PRIMARY),'primary');assert.equal(boothNode(BOOTH_SECONDARY),'secondary');assert.equal(boothNode('unknown'),'unknown');
 assert.ok(boothHost(BOOTH_PRIMARY));assert.ok(!boothHost('attacker.example'));assert.ok(!boothOrigin('https://attacker.example'));
});
test('secondary forwards bounded booth requests to the fixed primary and preserves playback headers',async()=>{
 const request={pathname:'/day/12/api/booth/media/abc',method:'GET',headers:new Headers({range:'bytes=0-9',cookie:'booth_visitor=abc'})};
 let calls=0;
 const result=await forwardBooth(request,BOOTH_SECONDARY,async(url,options)=>{
  calls++;assert.equal(url,`https://${BOOTH_PRIMARY}${request.pathname}`);assert.equal(options.headers.get('range'),'bytes=0-9');assert.equal(options.redirect,'error');
  return new Response('1234567890',{status:206,headers:{'Content-Range':'bytes 0-9/100','Set-Cookie':'booth_visitor=abc; Secure'}});
 });
 assert.equal(calls,1);assert.equal(result.status,206);assert.equal(result.headers['content-range'],'bytes 0-9/100');
 assert.equal(await forwardBooth(request,BOOTH_PRIMARY),null);
 assert.equal(await forwardBooth({...request,pathname:'/day/1/'},BOOTH_SECONDARY),null);
});
test('primary failure closes admission instead of creating a second booth',async()=>{
 const result=await forwardBooth({pathname:'/day/12/api/booth/state',method:'GET',headers:new Headers()},BOOTH_SECONDARY,async()=>{throw Error('offline')});
 assert.equal(result.status,503);assert.match(result.body,/Premiere/);
});
