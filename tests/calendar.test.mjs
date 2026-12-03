import test from 'node:test';
import assert from 'node:assert/strict';
import {calendarDays} from '../hub/calendar.js';
const days=[{day:1,status:'published',example:'day-01-url-shortener'},{day:3,status:'planned',example:'day-03-caching'},{day:4,status:'planned'}];
test('public calendar excludes draft routes and internal source directories',()=>{
 const result=calendarDays(days);
 assert.equal(result[0].href,'/day/1/');assert.equal(result[1].href,null);assert.equal(result[1].preview,undefined);
 assert.ok(result.every(day=>!('example' in day)));
});
test('local calendar exposes only included drafts without marking them published',()=>{
 const result=calendarDays(days,true);
 assert.deepEqual(result[1],{day:3,status:'planned',preview:true,href:'/day/3/'});
 assert.equal(result[2].href,null);assert.equal(result[2].preview,undefined);
 assert.equal(days[1].status,'planned');
});
