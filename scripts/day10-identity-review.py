"""Second-pass evidence review of the frozen 1,593-record uncertainty queue.

Names/proximity alone never authorize a merge. Administrative sections need
unique opposite directed network endpoints; historical channels need two official
GNIS anchors within 250 m of a uniquely named parent. All other cases retain reasons.
"""
import gzip,json,sqlite3,zlib,functools
from pathlib import Path
from shapely import wkb
from shapely.geometry import Point
from shapely.ops import transform
from pyproj import Transformer
ROOT=Path(__file__).resolve().parents[1];b=ROOT/'examples/day-10-river-atlas/lib';c=ROOT/'.harper/river-national'
def read(n):return {x['id']:x for x in map(json.loads,gzip.open(b/(n+'.jsonl.gz'),'rt'))}
r=read('rivers');g=read('geometry');e=read('endpoints');m=json.loads((b/'river-identities.json').read_text());baseline=json.loads((ROOT/'scripts/data/day10-identity-review-baseline.json').read_text());u=set(baseline['unresolvedIdentityIds']);assert all(baseline[k]==m[k] for k in ['datasetVersion','geometryVersion']);a=json.loads((c/'identity-audit.json').read_text());db={x:sqlite3.connect(f'file:{c}/{x}-extents.sqlite?mode=ro',uri=True) for x in ['US','CA','MX']};proj=Transformer.from_crs(4326,5070,always_xy=True).transform
@functools.lru_cache(maxsize=3000)
def shape(i):
 gid=g[i].get('geometryId')
 if not gid or ':' not in gid:return None
 country,key=gid.split(':',1);row=db[country].execute('select geometry from extents where identity=?',(key,)).fetchone()
 return transform(proj,wkb.loads(zlib.decompress(row[0]))) if row and row[0] else None
def ends(i):
 x=g[i] if g[i]['status']=='derived' else e.get(i,{})
 keys=['upstream','downstream'] if x is g[i] else ['source','mouth']
 if all(k+'Lon' in x for k in keys):return [Point(*proj(x[k+'Lon'],x[k+'Lat'])) for k in keys]
 return None
from collections import defaultdict,Counter
assert len(u)==1593
membership={i:x['id'] for x in m['groups'] for i in x['members']}
# Base groups are only used to collapse multiple IDs for the same candidate network.
links=[];checks=defaultdict(list);directed=[]
def network(i):
 gid=g[i].get('geometryId','')
 if ':' not in gid:return None
 country,key=gid.split(':',1)
 row=db[country].execute('select status,upLon,upLat,downLon,downLat from extents where identity=?',(key,)).fetchone()
 return row if row and row[0]=='derived' and all(z is not None for z in row[1:]) else None
pairs=[p for p in a['uncertainPairs'] if any(i in u for i in p['records'])]
# Prioritize the largest mapped networks, then evaluate every pair.
pairs.sort(key=lambda p:-max((shape(i).length if shape(i) is not None else 0) for i in p['records']))
for p in pairs:
 x,y=p['records'];sx,sy=shape(x),shape(y)
 if sx is None or sy is None:
  detail={'records':[x,y],'reason':'missing_comparable_geometry'}
 else:
  distance=sx.distance(sy)
  detail={'records':[x,y],'reason':'separate_mapped_paths' if distance>1000 else 'nearby_or_touching_paths_without_identity_proof','pathGapM':round(distance,2),'geometryIds':[g[x]['geometryId'],g[y]['geometryId']]}
  nx,ny=network(x),network(y)
  if nx and ny and r[x]['regionCode']!=r[y]['regionCode']:
   ex=[Point(*proj(*nx[j:j+2])) for j in [1,3]];ey=[Point(*proj(*ny[j:j+2])) for j in [1,3]]
   forward=ex[1].distance(ey[0]);reverse=ey[1].distance(ex[0])
   if (forward<=10)!=(reverse<=10):
    up,down=(x,y) if forward<=10 else (y,x)
    directed.append({'parent':down,'child':up,'method':'administrative_directed_sections','gapM':round(min(forward,reverse),3),'toleranceM':10,'geometryIds':[g[down]['geometryId'],g[up]['geometryId']]})
 for i in [x,y]:
  if i in u:checks[i].append(detail)
# No automatic decisions at ambiguous branching joins.
up_counts=Counter(l['child'] for l in directed);down_counts=Counter(l['parent'] for l in directed)
links.extend(l for l in directed if up_counts[l['child']]==1 and down_counts[l['parent']]==1)
for x in a['channelChecks']:
 i=x['id']
 if i not in u:continue
 ep=e.get(i,{});ce=ends(i);accepted={};near=[]
 for p in x['candidates']:
  pg=shape(p)
  if pg is None:continue
  ref=Point(*proj(r[i]['lon'],r[i]['lat'])).distance(pg)
  if ref>10000:continue
  distances=[z.distance(pg) for z in ce] if ce else None
  near.append({'id':p,'referenceGapM':round(ref,1),'endGapsM':[round(z,1) for z in distances] if distances else None})
  # Use official historic-channel anchors, not guessed ends of disconnected geometry.
  if ep.get('authority')=='USGS GNIS' and ep.get('status')=='both':
   ds=[Point(*proj(ep[k+'Lon'],ep[k+'Lat'])).distance(pg) for k in ['source','mouth']]
   if max(ds)<=250:accepted[membership.get(p,p)]=(p,ds)
 if len(accepted)==1:
  p,ds=next(iter(accepted.values()))
  links.append({'parent':p,'child':i,'method':'official_channel_parent_anchors','toleranceM':250,'anchorDistancesM':[round(z,3) for z in ds],'authorityId':ep['authorityId'],'sourceUrl':ep['sourceUrl']})
 checks[i].append({'reason':'channel_parent_not_verified' if near else 'no_nearby_mapped_parent','nearbyCandidates':near})
for review in json.loads((ROOT/'scripts/data/day10-identity-reviews.json').read_text()):
 assert review['parent'] in r and review['child'] in u
 links.append({**review,'method':'documented_river_relationship'})
# Every input record gets a traceable outcome, including those that remain uncertain.
report={'schemaVersion':1,**{k:baseline[k] for k in ['datasetVersion','geometryVersion']},'recordsEvaluated':len(u),'links':links,'records':[]}
for i in sorted(u,key=int):
 evidence=[l for l in links if i in [l['parent'],l['child']]]
 report['records'].append({'id':i,'name':r[i]['name'],'status':'supported_relationship' if evidence else 'unresolved','checks':checks[i] or [{'reason':'insufficient_identity_evidence'}]})
report['countsByMethod']=dict(Counter(l['method'] for l in links))
(b/'identity-review.json').write_text(json.dumps(report,separators=(',',':'))+'\n')
print(json.dumps({k:v for k,v in report.items() if k not in ['links','records']}),flush=True)
