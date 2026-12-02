import test from 'node:test';
import assert from 'node:assert/strict';
import { clickAccounting, campaignOrder } from '../examples/day-01-url-shortener/lib/campaigns.js';
test('campaign order mixes short codes consistently and places Harper last without changing dates',()=>{
 const rows=[{id:'A000000',destination:'https://www.harper.fast/',createdAt:30},{id:'C000000',destination:'https://www.nps.gov/yell/index.htm',createdAt:10},{id:'B000000',destination:'https://www.traveliowa.com/',createdAt:20},{id:'0000000',destination:'https://github.com/HarperFast/harper',createdAt:40}];
 const original=structuredClone(rows); const sorted=rows.toSorted(campaignOrder);
 assert.deepEqual(sorted.map(r=>r.id),['B000000','C000000','0000000','A000000']);
 assert.deepEqual(rows,original);assert.deepEqual(sorted.map(r=>r.createdAt),[20,10,40,30]);
});
test('legacy click totals bootstrap once and survive event expiry and future clicks',async()=>{
 const counts=new Map(), clicks=new Map([['old',{id:'old',linkId:'one',occurredAt:Date.now()-2*86400000}],['other',{id:'other',linkId:'two'}]]);
 const accounting=clickAccounting({transaction:fn=>fn(),totals:{get:id=>counts.get(id),update:async id=>({...counts.get(id),addTo(field,value){this[field]=(this[field]||0)+value;},async save(){counts.set(id,{total:this.total});}})},events:{async *search({conditions}){for(const click of clicks.values())if(click.linkId===conditions[0].value)yield click;},put:async(id,event)=>clicks.set(id,event)}});
 assert.equal(await accounting.total('one'),1);
 // Existing counters are initialized once by the deployment migration.
 counts.set('one',{total:1});
 clicks.delete('old');assert.equal(await accounting.total('one'),1);
 await accounting.record({id:'new',linkId:'one',occurredAt:Date.now()});assert.equal(await accounting.total('one'),2);
 assert.equal(await accounting.total('empty'),0);
});
