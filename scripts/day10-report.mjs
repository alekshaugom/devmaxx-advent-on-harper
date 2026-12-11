import {readFile,writeFile,readdir,stat} from 'node:fs/promises';
import {resolve,join} from 'node:path';
const root=resolve(import.meta.dirname,'..'),dir=resolve(root,'.harper/database/advent_day10');
const samples=JSON.parse(await readFile(resolve(root,'.harper/river-measurements.json'),'utf8'));
const benchmark=JSON.parse(await readFile(resolve(root,'.harper/day10-search-benchmark.json'),'utf8'));
const byLabel=(label)=>samples.findLast(s=>s.label===label);
const dataset=JSON.parse(await readFile(resolve(root,'examples/day-10-river-atlas/lib/dataset.json'),'utf8'));
const enrichment=JSON.parse(await readFile(resolve(root,'examples/day-10-river-atlas/lib/endpoint-coverage.json'),'utf8'));
const geometry=JSON.parse(await readFile(resolve(root,'examples/day-10-river-atlas/lib/geometry-coverage.json'),'utf8'));
const measurementPrefix=process.argv[2]||'na';
const baseline=byLabel('hub-before-day10'),empty=byLabel('empty-native-indexes'),loaded=byLabel(measurementPrefix+'-after-import'),cold=byLabel(measurementPrefix+'-restart-before-search'),warm=byLabel(measurementPrefix+'-warm-search'),pilot=byLabel('warm-search');
async function bytes(path){const s=await stat(path);if(!s.isDirectory())return s.size;let sum=0;for(const f of await readdir(path))sum+=await bytes(join(path,f));return sum;}
const indexDirs=(await readdir(dir)).filter(n=>n.endsWith('.fulltext'));
const nativeBytes=(await Promise.all(indexDirs.map(n=>bytes(join(dir,n))))).reduce((a,b)=>a+b,0);
const auditBytes=await bytes(join(dir,'transaction_logs'));
const mib=n=>(n/1048576).toFixed(1)+' MiB';
const report={measuredAt:warm.at,records:dataset.records,metrics:[
 {label:'Day 10 on disk',value:mib(warm.day10.logical),detail:`Includes ${mib(nativeBytes)} of native full-text indexes and ${mib(auditBytes)} of audit logs. Allocated disk: ${mib(warm.day10.allocated)}.`},
 {label:'Warm Harper process',value:mib(warm.rssMedian),detail:`Whole hub, two HTTP workers. Earlier hub baseline: ${mib(baseline.rssMedian)}; observed difference: ${mib(warm.rssMedian-baseline.rssMedian)}.`},
 {label:'Median native lookup',value:benchmark.lookupMedianMs+' ms',detail:`${benchmark.requests} sequential local searches; p95 ${benchmark.lookupP95Ms} ms. Browser/network and debounce time are separate.`}
],note:`Local macOS measurements, Harper 5.4.3. Exact SQL count verified: ${dataset.records.toLocaleString()} river records and ${enrichment.records.toLocaleString()} reported endpoint records and ${geometry.records.toLocaleString()} geometry audit records. Post-import RSS observed ${mib(loaded.rssMedian)}; restart before search ${mib(cold.rssMedian)}. RSS is resident memory for the complete shared process, including native code and other days; these snapshots are not an isolated allocation profile or peak-memory bound. No free-cluster capacity guarantee or worldwide-scale claim. Original 100,000-record pilot: ${mib(pilot.day10.logical)} disk and ${mib(pilot.rssMedian)} warm whole-hub RSS. Current disk includes reported coordinates and compact national-network outcomes; raw national source files are outside Harper. audit retention and compaction can reduce earlier import storage.`};
await writeFile(resolve(root,'examples/day-10-river-atlas/web/measurements.json'),JSON.stringify(report,null,2));
const evidence={...report,method:{rss:'Five ps RSS samples one second apart, median; includes all threads and native allocations.',disk:'Recursive file lengths plus allocated blocks, scoped to .harper/database/advent_day10. Source archive and application assets are separate.',benchmark:'30 sequential real HTTP requests across five river/geographic query patterns; current index coverage; 20 river or 8 place results maximum.',caveats:'macOS RSS changes with paging, GC and shared-hub activity. Baseline and treatment are sequential snapshots, not controlled process allocation attribution. Empty-index startup was transiently higher than warm restart. Production constraints not verified.'},endpointManifest:enrichment,geometryManifest:geometry,nativeIndexBytes:nativeBytes,auditBytes,baseline,empty,loaded,cold,warm,pilot,benchmark};
await writeFile(resolve(root,'examples/day-10-river-atlas/measurements.json'),JSON.stringify(evidence,null,2));
console.log(JSON.stringify(report,null,2));
