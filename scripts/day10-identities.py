"""Build compact, dataset-wide identities without merging by name or proximity."""
import gzip,json,hashlib,sqlite3,zlib
from shapely import wkb
from pathlib import Path
base=Path(__file__).resolve().parents[1]/'examples/day-10-river-atlas/lib'
def read(name):
 with gzip.open(base/(name+'.jsonl.gz'),'rt') as f:return {r['id']:r for r in map(json.loads,f)}
rivers=read('rivers'); geometry=read('geometry')
parent={i:i for i in rivers}
def root(i):
 while parent[i]!=i:
  parent[i]=parent[parent[i]];i=parent[i]
 return i
def union(a,b):parent[root(b)]=root(a)
keys={}
for i,g in geometry.items():
 if g.get('status')!='derived' or not g.get('geometryId'):continue
 key=(g.get('sourceUrl'),g['geometryId'],*(g.get(k) for k in ['upstreamLat','upstreamLon','downstreamLat','downstreamLon']))
 if key in keys:union(keys[key],i)
 else:keys[key]=i
# Independently reviewed same-river sections: upstream GNIS 201759 and lower GNIS 833610.
# USGS describes one South Platte from central Colorado through Denver to North Platte.
# The derived 201759 network already reaches that confluence, so no endpoints are invented/spliced.
reviewed=[{'ids':['5439679','5699716'],'representative':'5439679','source':'https://www.usgs.gov/centers/colorado-water-science-center/science/nawqa-south-platte-river-basin-study','note':'Same South Platte River, separately recorded upper/lower sections. Use the complete supported national mapped extent on 5439679.'}]
# Parent-river grouping, not a claim that the disconnected channels are one continuous branch.
reviewed.append({'ids':['5075323','5079175','5079177','5079178'],'representative':'5075323','kind':'parent_river','source':'https://pubs.usgs.gov/publication/sir20235024/full','note':'Three separately named South Channel Platte River reaches (GNIS 833567, 833569, 833568) belong under Platte River (GNIS 835915). Preserve channel records; do not splice their endpoints or imply a continuous South Channel. National mapped reach gaps are approximately 14 km and 75 km. Parent overview uses published GNIS source/mouth bounds, not derived continuous geometry.','overview':{'west':-100.6758333,'south':41.053888,'east':-95.8813986,'north':41.1138889},'overviewSource':'https://edits.nationalmap.gov/apps/gaz-domestic/public/search/names/835915'})
# Consume the complete national audit. Publishing refuses missing or stale evidence.
audit_path=base.parents[2]/'.harper/river-national/identity-audit.json'
audit=json.loads(audit_path.read_text())
for key,filename in [('datasetVersion','dataset'),('geometryVersion','geometry-coverage')]:
 assert audit[key]==json.loads((base/(filename+'.json')).read_text())['version'], 'Stale identity audit'
assert audit['recordsEvaluated']==len(rivers)
second=json.loads((base/'identity-review.json').read_text())
assert all(second[k]==audit[k] for k in ['datasetVersion','geometryVersion'])
audit['links'] += second['links']
from collections import Counter
audit['countsByMethod']=dict(Counter(l['method'] for l in audit['links']))
for link in audit['links']:union(link['parent'],link['child'])
endpoints=read('endpoints')
for review in reviewed:
 assert all(i in rivers for i in review['ids'])
 if review.get('kind') != 'parent_river': assert geometry[review['representative']]['status']=='derived'
 for i in review['ids']:union(review['representative'],i)
groups={}
for i in rivers:groups.setdefault(root(i),[]).append(i)
merged=[]
dbs={c:sqlite3.connect(f'file:{base.parents[2]}/.harper/river-national/{c}-extents.sqlite?mode=ro',uri=True) for c in ['US','CA','MX']}
links_by_group={}
for link in audit['links']:links_by_group.setdefault(root(link['parent']),[]).append(link)
method_labels={
 'shared_official_identity':'Shared official river identity',
 'same_name_official_section_anchors':'Same-name section with both official anchors on the parent mapped path',
 'same_name_contained_section':'Same-name section contained in the parent mapped path',
 'same_name_directed_sections':'Connected directed same-name sections',
 'named_channel_two_ended_connection':'Named channel joining the parent at both ends',
}
for group_root,ids in groups.items():
 if len(ids)<2:continue
 evidence=links_by_group.get(group_root,[])
 review=next((r for r in reviewed if r['representative'] in ids),None)
 parent_links=[l for l in evidence if l['method']!='shared_official_identity']
 parents={l['parent'] for l in parent_links};children={l['child'] for l in parent_links}
 top_parents=parents-children
 # A unique supported parent wins over a shorter channel or section, independently of result order.
 if review:representative=review['representative']
 elif len(top_parents)==1:representative=next(iter(top_parents))
 else:representative=min(ids,key=lambda i:(geometry[i].get('status')!='derived',int(i)))
 countries=sorted({c for i in ids for c in rivers[i].get('countryCodes',[rivers[i]['countryCode']])})
 assert set(countries) <= {'US','CA','MX'}
 group={'id':representative,'members':sorted(ids,key=int),'evidence':evidence}
 if review:group['reviewSource']=review['source']
 kinds=set(l['method'] for l in parent_links)
 if (review and review.get('kind')=='parent_river') or kinds & {'named_channel_two_ended_connection','official_channel_parent_anchors'} or any(l.get('kind')=='parent_river' for l in evidence):
  group['kind']='parent_river'
  group['note']='Channels are listed under their supported parent river. Original source records remain separate in the details; channel endpoints are not substituted for the parent’s source or mouth.'
 elif parent_links:group['kind']='river_sections';group['note']='Supported sections share one river result. The fuller parent mapped extent supplies the coordinates; records without a supported continuous extent remain unresolved.'
 else:group['kind']='shared_identity';group['note']='These source records share an official river or mapped-network identifier. Equal names alone are never merged.'
 if any(l['method']=='administrative_directed_sections' or (l['method']=='documented_river_relationship' and l.get('kind')=='river_sections') for l in evidence):
  group['geometryOverride']={'status':'unresolved','reason':'grouped_sections_extent_unresolved'}
  group['note']='Verified sections of the same river are grouped here. Their combined full-river endpoints remain unresolved; section endpoints are not presented as a whole-river pair.'
 if review and review.get('kind')=='parent_river':group.update({k:review[k] for k in ['note','overview','overviewSource']})
 elif group['kind']=='parent_river' and geometry[representative].get('status')!='derived':
  ep=endpoints.get(representative,{})
  if ep.get('status')=='both':
   group['overview']={'west':min(ep['sourceLon'],ep['mouthLon']),'east':max(ep['sourceLon'],ep['mouthLon']),'south':min(ep['sourceLat'],ep['mouthLat']),'north':max(ep['sourceLat'],ep['mouthLat'])}
   group['overviewSource']=ep['sourceUrl']
 # Conflicting coordinate pairs under a shared identity cannot silently select a section.
 pairs={tuple(geometry[i].get(k) for k in ['upstreamLat','upstreamLon','downstreamLat','downstreamLon']) for i in ids if geometry[i].get('status')=='derived'}
 if len(pairs)>1 and not review and not (len(top_parents)==1 and kinds <= {'same_name_contained_section','same_name_official_section_anchors','named_channel_two_ended_connection'}):
  group['geometryOverride']={'status':'unresolved','reason':'identity_extent_conflict'}
  group['note']+=' The grouped source records disagree about their extent; no combined endpoint pair is asserted.'
 if group.get('geometryOverride',{}).get('reason')=='grouped_sections_extent_unresolved':
  boxes=[]
  for i in ids:
   gid=geometry[i].get('geometryId','')
   if ':' not in gid:continue
   c,key=gid.split(':',1);row=dbs[c].execute('select geometry from extents where identity=?',(key,)).fetchone()
   if row and row[0]:boxes.append(wkb.loads(zlib.decompress(row[0])).bounds)
  if boxes:
   group['overview']={'west':min(b[0] for b in boxes),'south':min(b[1] for b in boxes),'east':max(b[2] for b in boxes),'north':max(b[3] for b in boxes)}
   group['overviewBasis']='national_geometry'
 group['memberRoles']={i:('River' if i==representative else 'Channel' if any(l['child']==i and (l['method'] in ['named_channel_two_ended_connection','official_channel_parent_anchors'] or l.get('kind')=='parent_river') for l in evidence) or (review and review.get('kind')=='parent_river') else 'Section / source record') for i in ids}
 merged.append(group)
# Unresolved candidates are visible, but are not counted as proven duplicate rivers.
uncertain_ids={i for pair in audit['uncertainPairs'] if root(pair['records'][0])!=root(pair['records'][1]) for i in pair['records']}
uncertain_ids.update(x['id'] for x in audit['channelChecks'] if x['status']=='unresolved' and x['candidates'] and not any(root(x['id'])==root(p) for p in x['candidates']))
unresolved_ids=sorted(uncertain_ids,key=int)
summary={'recordsEvaluated':len(rivers),'recordsByCountry':audit['recordsByCountry'],'candidatePairsEvaluated':audit['candidatePairsEvaluated'],'methods':audit['countsByMethod'],'channelCandidatesEvaluated':len(audit['channelChecks']),'unresolvedCandidateRecords':len(unresolved_ids),'reviewedGroups':len(reviewed),'secondPassRecordsEvaluated':second['recordsEvaluated'],'secondPassLinksAccepted':len(second['links'])}
manifest={'datasetVersion':json.loads((base/'dataset.json').read_text())['version'],'geometryVersion':json.loads((base/'geometry-coverage.json').read_text())['version'],'sourceRecords':len(rivers),'consolidatedEntries':len(groups),'mergedGroups':len(merged),'reviewed':reviewed,'audit':summary,'unresolvedIdentityIds':unresolved_ids,'unresolvedIdentityReasons':{x['id']:sorted({c['reason'] for c in x['checks']}) for x in second['records'] if x['id'] in uncertain_ids},'groups':merged}
# QA: complete partition, one representative, no contradictory memberships.
seen=set()
for group in merged:
 assert group['id'] in group['members']
 assert not seen.intersection(group['members']);seen.update(group['members'])
 assert set(group['memberRoles'])==set(group['members'])
assert len(rivers)-len(seen)+len(merged)==manifest['consolidatedEntries']
(base/'river-identities.json').write_text(json.dumps(manifest,separators=(',',':'))+'\n')
print(json.dumps({k:v for k,v in manifest.items() if k not in ['groups','reviewed','unresolvedIdentityIds','unresolvedIdentityReasons']}))
