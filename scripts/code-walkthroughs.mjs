import { readFile, writeFile, copyFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { format } from 'prettier';
const root=resolve(import.meta.dirname,'..');
const examples={1:'day-01-url-shortener',2:'day-02-rate-limiter',3:'day-03-caching'};
// Excerpts are extracted from the deployed source, never maintained as parallel implementations.
const specs={
1:[
 ['schema','schema.graphql','Data model',null,null,'Short codes map to destinations. Each click is a separate event; cumulative totals have their own record.','Harper stores these records in the Day 1 database. The tables are private; the application exposes the routes.'],
 ['create','resources.js','Create a link','export class Links','export class Redirect','Validate a destination, allocate a short code, and save its mapping inside a transaction.','The shared creation lock protects code allocation and the demo’s creation quota.'],
 ['codes','lib/domain.js','Allocate a code','const alphabet','export function assertDestination','Generate seven random characters and reject collisions or reserved routes.','The caller holds the creation lock until the mapping is saved.'],
 ['redirect','resources.js','Resolve & redirect','export class Redirect','export class Dashboard','Read the mapping, record a GET visit, then return an HTTP 302 to the destination.','HEAD inspections do not create click events. Bot GET requests can still count.'],
 ['count','lib/campaigns.js','Count a visit','export function clickAccounting',null,'Store a unique click event and increment the cumulative total within one transaction.','An atomic delta avoids overwriting another concurrent increment.'],
 ['subscribe','resources.js','Subscribe to changes','function feed(', 'export class LinkFeed','Subscribe to Harper table changes and stream notifications to connected clients.','The subscription is backend functionality. Browser rendering and chart code are omitted.']
],
2:[
 ['schema','schema.graphql','Bucket schema',null,'type DemoQuota','One private record holds each client’s tokens, refill timestamp, and admission totals.','Session plus client key identifies the bucket; different clients have separate allowances.'],
 ['algorithm','lib/bucket.js','Refill & consume','export function snapshot','export function validate','Refill from elapsed time, cap at capacity, then spend one token or calculate a retry delay.','Capacity and refill rate are inputs to the same algorithm, not separate implementations.'],
 ['request','resources.js','Lock & respond','export class Attempt','export class State','Lock the bucket, compute a decision, save it, and return 200 or 429.','The transaction and record lock serialize concurrent requests for the same bucket.'],
 ['configure','resources.js','Save the policy','export class Configure','let activeConnections','Persist the chosen capacity and refill rate, and reset the bucket to full.','Changing settings preserves accepted and rejected lifetime totals.'],
 ['policy','lib/bucket.js','Resolve the policy','export function policyFor','export function validateSettings','Use saved per-client settings when present; otherwise fall back to the default policy.','The selectors below and above edit the same playground settings.']
],
3:[
 ['schema','schema.graphql','Cache schema',null,null,'The origin and cached snapshot live in distinct Harper tables. Visits and push events are tracked separately.','The cache table’s default expiration is overridden per entry by the source adapter.'],
 ['origin','resources.js','Read the origin','async function origin','PageCache.sourcedFrom','Read the origin table and record the fetch. Optional upstream delay is explicitly simulated.','Direct reads use this helper without going through PageCache.'],
 ['source','resources.js','Cache source','PageCache.sourcedFrom','  async *subscribe','Register the native source adapter and set the freshness deadline for each loaded record.','Passive modes use the selected TTL. Active modes use the session deadline for cleanup, not a short freshness timer.'],
 ['request','resources.js','Choose the read path','export class CacheRead','export class CacheState','Route requests either to origin or through the native Harper cache.','mustRevalidate waits for fresh data except in stale-while-revalidate mode.'],
 ['push','resources.js','Listen & push','  async *subscribe','export class CacheStart','Subscribe to origin-table changes and deliver native cache update or invalidation events.','This runs independently of browser reads. Inspection polling only observes the result.'],
 ['change','resources.js','Change the origin','export class CacheChange','export class CacheInvalidate','The sale changes the origin price and version with atomic relative updates.','The sale handler does not update the cache. Active-cache subscriptions propagate the change.'],
 ['invalidate','resources.js','Invalidate a copy','export class CacheInvalidate',null,'Explicitly invalidate the selected cache entry. A subsequent read reloads it.','Invalidation does not itself fetch a replacement record.']
]};
export async function walkthroughData(day){
 const example=examples[day];if(!example)return null;
 const sections=[];
 for(const [id,file,title,start,end,summary,why] of specs[day]){
  const raw=await readFile(resolve(root,'examples',example,file),'utf8');
  const formatted=await format(raw,{parser:file.endsWith('graphql')?'graphql':'babel',printWidth:68,singleQuote:true});
  let a=start?formatted.indexOf(start):0;if(a<0)throw Error(`Missing walkthrough start: ${day} ${id} ${start}`);
  let b=end?formatted.indexOf(end,a+1):formatted.length;if(b<0)throw Error(`Missing walkthrough end: ${day} ${id} ${end}`);
  const code=formatted.slice(a,b).trim();
  sections.push({id,file,title,summary,why,code});
 }
 return {day,example,sections};
}
export async function writeWalkthrough(day,dest){
 const data=await walkthroughData(day);if(!data)return;
 await writeFile(resolve(dest,'code.json'),JSON.stringify(data));
 for(const file of ['code.js','code.css'])await copyFile(resolve(root,'hub/walkthrough',file),resolve(dest,file));
}
