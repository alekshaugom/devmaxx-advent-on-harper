"""Audit every directory record for supported same-river and parent-channel relationships.

Requires the already-processed national datasets; no network access or database mutation.
Names identify candidates only. Merges require a shared official identity, geometric
containment, directed same-name continuity, or a channel joining its named parent at BOTH ends.
"""
import gzip,json,re,unicodedata,sqlite3,zlib,math,time
from pathlib import Path
from collections import defaultdict,Counter
from functools import lru_cache
from shapely import wkb
from shapely.geometry import box,Point
from shapely.strtree import STRtree
from shapely.ops import transform
from pyproj import Transformer
ROOT=Path(__file__).resolve().parents[1];BASE=ROOT/'examples/day-10-river-atlas/lib';CACHE=ROOT/'.harper/river-national'
def read(name):
 with gzip.open(BASE/(name+'.jsonl.gz'),'rt') as f:return {r['id']:r for r in map(json.loads,f)}
def norm(s):return ' '.join(re.findall(r'[a-z0-9]+',''.join(c for c in unicodedata.normalize('NFKD',s).casefold() if not unicodedata.combining(c))))
def channel_parent(name):
 n=norm(name)
 if n.startswith('old ') and n.endswith(' channel'):n=n[4:]
 # Branch/fork names are NOT stripped: they usually name distinct tributaries.
 for pattern in [r'^(?:(?:old|east|west|north|south|middle|main|upper|lower) )?channel (?:of (?:the )?)?(.+)$',r'^(.+?) (?:(?:old|east|west|north|south|middle|main|upper|lower) )?channel$',r'^chenal (?:de la |de l |du |de )(.+)$',r'^brazo (?:de la |del |de )(.+)$',r'^bras (?:du nord |du sud |est |ouest )?(?:de la |de l |du |de )(.+)$']:
  m=re.match(pattern,n)
  if m:return m[1]
 return None
rivers=read('rivers');geometry=read('geometry');endpoints=read('endpoints')
versions={k:json.loads((BASE/f'{f}.json').read_text())['version'] for k,f in [('datasetVersion','dataset'),('geometryVersion','geometry-coverage')]}
dbs={c:sqlite3.connect(f'file:{CACHE}/{c}-extents.sqlite?mode=ro',uri=True) for c in ['US','CA','MX']}
project=Transformer.from_crs(4326,5070,always_xy=True).transform
@lru_cache(maxsize=1500)
def shape(gid):
 if not gid or ':' not in gid:return None
 c,i=gid.split(':',1)
 if c not in dbs:return None
 row=dbs[c].execute('select geometry from extents where identity=?',(i,)).fetchone()
 if not row or not row[0]:return None
 g=wkb.loads(zlib.decompress(row[0]));return transform(project,g)
def xy(lon,lat):return Point(*project(lon,lat))
def ends(rid):
 g=geometry[rid]
 if g.get('status')=='derived':return xy(g['upstreamLon'],g['upstreamLat']),xy(g['downstreamLon'],g['downstreamLat'])
 e=endpoints.get(rid,{})
 if e.get('status')=='both':return xy(e['sourceLon'],e['sourceLat']),xy(e['mouthLon'],e['mouthLat'])
 return None
parent={i:i for i in rivers};links=[];unresolved=[];candidate_records=set();checked_pairs=0

def root(i):
 while parent[i]!=i:parent[i]=parent[parent[i]];i=parent[i]
 return i

def join(a,b,method,evidence):
 if root(a)==root(b):return
 parent[root(b)]=root(a)
 links.append({'parent':a,'child':b,'method':method,**evidence})
# An official ID still identifies a river even if its extent is unresolved.
identifiers={}
for rid in rivers:
 g=geometry[rid];ep=endpoints.get(rid,{})
 keys=[]
 if g.get('geometryId'):keys.append(('network',g.get('sourceUrl'),g['geometryId']))
 if ep.get('authorityId'):keys.append(('authority',ep.get('authority'),ep['authorityId']))
 for key in keys:
  if key in identifiers:join(identifiers[key],rid,'shared_official_identity',{'identity':list(key)})
  else:identifiers[key]=rid
print('Shared official identities:',len(links),flush=True)
byname=defaultdict(list)
for rid,r in rivers.items():byname[norm(r['name'])].append(rid)
# Load only envelopes for repeated primary names. Full paths are cached on demand.
repeat_ids={i for ids in byname.values() if len(ids)>1 for i in ids}
gid_ids=defaultdict(list)
for i in repeat_ids:
 if geometry[i].get('geometryId'):gid_ids[geometry[i]['geometryId']].append(i)
bounds={};lengths={}
for c,db in dbs.items():
 for ident,blob in db.execute('select identity,geometry from extents'):
  gid=c+':'+ident
  if gid not in gid_ids or not blob:continue
  g=wkb.loads(zlib.decompress(blob));bb=g.bounds
  # Geographic envelopes prefilter; all acceptance distances use projected paths.
  bounds[gid]=bb
 print('Indexed envelopes',c,len(bounds),flush=True)
for ordinal,(name,ids) in enumerate(byname.items()):
 if len(ids)<2:continue
 reps={root(i):i for i in ids};ids=list(reps.values())
 mapped=[i for i in ids if geometry[i].get('geometryId') in bounds]
 if len(mapped)<2:continue
 candidate_records.update(mapped)
 boxes=[box(*bounds[geometry[i]['geometryId']]).buffer(.0005) for i in mapped];tree=STRtree(boxes)
 for a,i in enumerate(mapped):
  for b in tree.query(boxes[a]):
   b=int(b)
   if b<=a:continue
   j=mapped[b]
   if root(i)==root(j):continue
   checked_pairs+=1
   gi=shape(geometry[i]['geometryId']);gj=shape(geometry[j]['geometryId'])
   if gi is None or gj is None:continue
   lengths[i]=gi.length;lengths[j]=gj.length
   # A section's entire path and both anchors must lie on the fuller same-name path.
   full,part,fg,pg=(i,j,gi,gj) if gi.length>=gj.length else (j,i,gj,gi)
   pe=ends(part)
   if pe and pg.length>0 and fg.length>pg.length*1.05 and max(p.distance(fg) for p in pe)<=30:
    ratio=pg.intersection(fg.buffer(30)).length/pg.length
    if ratio>=.98:
     join(full,part,'same_name_contained_section',{'coverage':round(ratio,5),'toleranceM':30});continue
   # Consecutive supported named reaches: exactly one directed connection, within 10 m.
   if geometry[i]['status']=='derived' and geometry[j]['status']=='derived':
    ie,je=ends(i),ends(j);forward=ie[1].distance(je[0]);reverse=je[1].distance(ie[0])
    if (forward<=10) != (reverse<=10):
     upstream,downstream=(i,j) if forward<=10 else (j,i)
     join(downstream,upstream,'same_name_directed_sections',{'upstream':upstream,'downstream':downstream,'gapM':round(min(forward,reverse),3)});continue
   unresolved.append({'records':[i,j],'reason':'overlapping_name_without_supported_continuity'})
 if ordinal%10000==0:print('Checked names',ordinal,'pairs',checked_pairs,'accepted',len(links),flush=True)
# Unmapped or unresolved same-name sections can still carry two official GNIS anchors.
# Accept only one supported parent whose directed LineString contains both anchors in order.
anchored_checks=[]
for rid,r in rivers.items():
 if geometry[rid].get('status')=='derived':continue
 ep=endpoints.get(rid,{})
 if ep.get('authority')!='USGS GNIS' or ep.get('status')!='both':continue
 ce=ends(rid)
 if not ce or ce[0].distance(ce[1])<1000:continue
 accepted={}
 for pid in byname[norm(r['name'])]:
  if root(pid)==root(rid) or geometry[pid].get('status')!='derived':continue
  gid=geometry[pid].get('geometryId');bb=bounds.get(gid)
  if not bb:continue
  # Cheap geographic filter before loading a path.
  if not all(bb[0]-.003<=ep[k+'Lon']<=bb[2]+.003 and bb[1]-.003<=ep[k+'Lat']<=bb[3]+.003 for k in ['source','mouth']):continue
  pg=shape(gid)
  if pg is None or pg.geom_type!='LineString':continue
  distances=[p.distance(pg) for p in ce]
  if max(distances)>250:continue
  pe=ends(pid);start,end=[pg.project(p) for p in pe];a,b=[pg.project(p) for p in ce]
  if (end-start)*(b-a)<=0 or abs(b-a)<1000:continue
  if not min(start,end)-30<=min(a,b) or not max(a,b)<=max(start,end)+30:continue
  accepted[root(pid)]=(pid,distances)
 if len(accepted)==1:
  pid,distances=next(iter(accepted.values()))
  join(pid,rid,'same_name_official_section_anchors',{'authorityId':ep['authorityId'],'sourceUrl':ep['sourceUrl'],'anchorDistancesM':[round(d,3) for d in distances],'toleranceM':250})
  anchored_checks.append({'id':rid,'parent':pid})
print('Same-name audit complete:',checked_pairs,'pairs',len(links),'links',flush=True)
# Explicit named channels must connect to the uniquely matching parent's network at both ends.
channel_checks=[]
for rid,r in rivers.items():
 pname=channel_parent(r['name'])
 if not pname:continue
 candidates=byname.get(pname,[]);ce=ends(rid);accepted={}
 for pid in candidates:
  if root(pid)==root(rid):continue
  pg=shape(geometry[pid].get('geometryId'))
  if pg is None or ce is None:continue
  distances=[p.distance(pg) for p in ce]
  if max(distances)<=50:accepted[root(pid)]=(pid,distances)
 if len(accepted)==1:
  pid,distances=next(iter(accepted.values()))
  join(pid,rid,'named_channel_two_ended_connection',{'parentName':rivers[pid]['name'],'endDistancesM':[round(d,3) for d in distances],'toleranceM':50})
  channel_checks.append({'id':rid,'status':'grouped','parent':pid})
 else:channel_checks.append({'id':rid,'status':'unresolved','reason':'ambiguous_parent' if len(accepted)>1 else 'no_unique_two_ended_parent_connection','candidates':candidates})
# Summaries and a per-record audit include unique names, namesakes, and unresolved candidates.
groups=defaultdict(list)
for rid in rivers:groups[root(rid)].append(rid)
result={'schemaVersion':1,**versions,'recordsEvaluated':len(rivers),'candidatePairsEvaluated':checked_pairs,'links':links,'channelChecks':channel_checks,'uncertainPairs':unresolved,'countsByMethod':dict(Counter(l['method'] for l in links)),'anchorSectionsAccepted':len(anchored_checks),'recordsByCountry':dict(Counter(r['countryCode'] for r in rivers.values()))}
path=CACHE/'identity-audit.json';path.write_text(json.dumps(result,separators=(',',':'))+'\n')
with gzip.open(CACHE/'identity-record-audit.jsonl.gz','wt') as out:
 for rid,r in rivers.items():
  state='grouped' if len(groups[root(rid)])>1 else 'same_name_unresolved_or_distinct' if len(byname[norm(r['name'])])>1 else 'no_duplicate_primary_name'
  out.write(json.dumps({'id':rid,'name':r['name'],'group':root(rid),'status':state})+'\n')
print(json.dumps({k:v for k,v in result.items() if k not in ['links','channelChecks','uncertainPairs']}),flush=True)
print('Channels',Counter(r['status'] for r in channel_checks),'uncertain overlapping pairs',len(unresolved),flush=True)
