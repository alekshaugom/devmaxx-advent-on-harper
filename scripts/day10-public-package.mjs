// Only the publishable national/official enrichment is included in release archives.
import { readFile, writeFile } from 'node:fs/promises';
import { gunzipSync, gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
export async function prepareRiverRelease(directory, {source = false} = {}) {
  const lib = source ? directory : join(directory, 'days/10/lib');
  const rows = gunzipSync(await readFile(join(lib,'geometry.jsonl.gz'))).toString().trim().split('\n').map(JSON.parse);
  let excluded = 0;
  const cleaned = rows.map(row => {
    if(row.sourceName !== 'GSriver continental network') return row;
    excluded++;
    return {id:row.id,status:'unresolved',reason:'publication_source_unavailable'};
  });
  const data = cleaned.map(JSON.stringify).join('\n')+'\n';
  const version = createHash('sha256').update(data).digest('hex').slice(0,16);
  await writeFile(join(lib,'geometry.jsonl.gz'),gzipSync(data));
  const meta = JSON.parse(await readFile(join(lib,'geometry-coverage.json')));
  const rivers = gunzipSync(await readFile(join(lib,'rivers.jsonl.gz'))).toString().trim().split('\n').map(JSON.parse);
  const country = new Map(rivers.map(r=>[r.id,r.countryCode]));
  if (meta.version !== version) meta.replacesVersions = [...new Set([...(meta.replacesVersions || []), meta.version])];
  meta.version=version;meta.coverage={};meta.reasons={};meta.derivedBySource={};
  for(const row of cleaned){
    const c=country.get(row.id);meta.coverage[c]??={derived:0,unresolved:0};meta.coverage[c][row.status]++;
    meta.reasons[row.reason]=(meta.reasons[row.reason]||0)+1;
    if(row.status==='derived')meta.derivedBySource[row.sourceName]=(meta.derivedBySource[row.sourceName]||0)+1;
  }
  meta.publication={excludedResearchOutcomes:cleaned.filter(r=>r.reason === "publication_source_unavailable").length,reason:'No explicit redistribution license supplied by the research dataset; national and reported-coordinate sources retained.'};
  await writeFile(join(lib,'geometry-coverage.json'),JSON.stringify(meta,null,2)+'\n');
  const identities = JSON.parse(await readFile(join(lib,'river-identities.json')));
  const excludedGroups=identities.groups.filter(g=>g.evidence.some(e=>e.identity?.[1]?.includes('figshare')));
  identities.groups=identities.groups.filter(g=>!excludedGroups.includes(g));
  identities.geometryVersion=version;
  identities.mergedGroups=identities.groups.length;
  identities.consolidatedEntries=identities.sourceRecords-identities.groups.reduce((n,g)=>n+g.members.length-1,0);
  identities.audit.methods.shared_official_identity-=excludedGroups.reduce((n,g)=>n+g.evidence.length,0);
  for(const g of excludedGroups)for(const id of g.members){
    if(!identities.unresolvedIdentityIds.includes(id))identities.unresolvedIdentityIds.push(id);
    identities.unresolvedIdentityReasons[id]=['insufficient_identity_evidence'];
  }
  identities.audit.unresolvedCandidateRecords=identities.unresolvedIdentityIds.length;
  await writeFile(join(lib,'river-identities.json'),JSON.stringify(identities)+'\n');
  const review=JSON.parse(await readFile(join(lib,'identity-review.json')));
  review.geometryVersion=version;
  await writeFile(join(lib,'identity-review.json'),JSON.stringify(review)+'\n');
  if (!source) await writeFile(join(lib,'release.json'),JSON.stringify({bootstrap:true,datasetVersion:meta.datasetVersion,geometryVersion:version})+'\n');
  console.log(`Day 10 release: ${rivers.length} records; ${excluded} research outcomes withheld; ${excludedGroups.length} research-only groups withheld.`);
}
