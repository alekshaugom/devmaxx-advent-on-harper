import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {format} from 'prettier';
import {walkthroughData} from '../scripts/code-walkthroughs.mjs';
import {requestClass} from '../hub/security.js';
test('walkthroughs contain actual formatted backend excerpts only',async()=>{
 for(const day of [1,2,3,4,5,6,7,8,9]){
  const data=await walkthroughData(day);assert.ok(data.sections.length>=(day>=5?3:4));
  for(const section of data.sections){
   assert.ok(['schema.graphql','resources.js','lib/domain.js','lib/store.js','lib/campaigns.js','lib/bucket.js','lib/input.js'].includes(section.file));
   const raw=await readFile(new URL(`../examples/${data.example}/${section.file}`,import.meta.url),'utf8');
   const source=await format(raw,{parser:section.file.endsWith('graphql')?'graphql':'babel',printWidth:68,singleQuote:true});
   assert.ok(source.includes(section.code),`${day}/${section.id} drifted from the backend`);
  }
  for(const file of ['code.js','code.css','code.json'])assert.equal(requestClass({pathname:`/day/${day}/${file}`,method:'GET'}),'static');
 }
 assert.equal(requestClass({pathname:'/day/1/resources.js',method:'GET'}),'action');
});

test('Day 12 booth walkthrough uses its own real source and keeps Premiere separate', async () => {
 const booth=await walkthroughData(12,'booth'), premiere=await walkthroughData(12);
 assert.equal(booth.sections.length,8);
 assert.ok(premiere.sections.some(s=>s.id==='pace'));
 assert.ok(!booth.sections.some(s=>s.id==='pace'));
 for(const section of booth.sections){
  const raw=await readFile(new URL(`../examples/${booth.example}/${section.file}`,import.meta.url),'utf8');
  const source=await format(raw,{parser:'babel',printWidth:68,singleQuote:true});
  assert.ok(source.includes(section.code),section.id);
 }
 assert.equal(requestClass({pathname:'/day/12/code-booth.json',method:'GET'}),'static');
});

test('Day 14 uses the shared frame and source-derived crawler / 3D walkthrough',async()=>{
 const data=await walkthroughData(14);assert.equal(data.sections.length,8);
 for(const section of data.sections){const raw=await readFile(new URL(`../examples/${data.example}/${section.file}`,import.meta.url),'utf8');const source=await format(raw,{parser:section.file.endsWith('graphql')?'graphql':'babel',printWidth:68,singleQuote:true});assert.ok(source.includes(section.code),section.id);}
 for(const file of ['frame.css','theme.css','code.js','code.css','code.json','graph3d.js'])assert.equal(requestClass({pathname:`/day/14/${file}`,method:'GET'}),'static');
 const html=await readFile(new URL('../examples/day-14-web-garden/web/index.html',import.meta.url),'utf8');assert.match(html,/class="day-main"/);assert.match(html,/class="intro-note"/);assert.match(html,/data-code-walkthrough="14"/);
});
