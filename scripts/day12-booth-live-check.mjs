import assert from 'node:assert/strict';
import {BOOTH_PRIMARY,BOOTH_SECONDARY,BOOTH_PUBLIC} from '../examples/day-12-premiere/lib/booth-routing.js';
for(const host of [BOOTH_PUBLIC,BOOTH_PRIMARY,BOOTH_SECONDARY]){
 const base='https://'+host;
 const booth=await fetch(base+'/day/12/');assert.equal(booth.status,200);
 assert.match(await booth.text(),/aria-current="page"\s*>\s*Video Booth/);
 const premiere=await fetch(base+'/day/12/premiere/');assert.equal(premiere.status,200);assert.match(await premiere.text(),/Play premiere/);
 const state=await fetch(base+'/day/12/api/booth/state');assert.equal(state.status,200);
 const data=await state.json();assert.equal(data.capacity,20);assert.equal(data.clipLimit,3);assert.ok(data.seats<=20);
 const code=await fetch(base+'/day/12/code-booth.json');assert.equal(code.status,200);assert.equal((await code.json()).sections.length,8);
 console.log('PASS booth, Premiere and seat state: '+host);
}
