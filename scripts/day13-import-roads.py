"""Rebuild the bounded Denver routing graph from the city's public centerlines.
Preserve FNODE/TNODE topology and one-way direction; never connect geometric crossings.
Run deliberately to refresh the bundled data; it is not part of application startup.
"""
import json, math, urllib.parse, urllib.request
from pathlib import Path
BASE='https://services1.arcgis.com/zdB7qR0BtYrg0Xpl/ArcGIS/rest/services/ODC_TRANS_STREET_L/FeatureServer/145'
BOUNDS=[-105.034,39.733,-104.975,39.766]
params={'f':'json','where':"STATUS = 'CONSTRUCTED'",'geometry':','.join(map(str,BOUNDS)),'geometryType':'esriGeometryEnvelope','inSR':4326,'outSR':4326,'spatialRel':'esriSpatialRelIntersects','outFields':'OBJECTID,FNODE,TNODE,FULLNAME,ONEWAY,FUNCLASS,TYPE','returnGeometry':'true','orderByFields':'OBJECTID','resultRecordCount':2000}
features=[]
while True:
 params['resultOffset']=len(features)
 with urllib.request.urlopen(BASE+'/query?'+urllib.parse.urlencode(params),timeout=60) as r: data=json.load(r)
 if 'error' in data: raise RuntimeError(data['error'])
 features.extend(data['features'])
 if not data.get('exceededTransferLimit'):break
nodes=[];edges=[];keys={}
def inside(p):return BOUNDS[0]<=p[0]<=BOUNDS[2] and BOUNDS[1]<=p[1]<=BOUNDS[3]
def node(key,p,name):
 if key not in keys:keys[key]=len(nodes);nodes.append([round(p[0],6),round(p[1],6),name])
 return keys[key]
def distance(a,b):
 x1,y1,x2,y2=map(math.radians,[a[0],a[1],b[0],b[1]])
 return 12742017.6*math.asin(min(1,math.sqrt(math.sin((y2-y1)/2)**2+math.cos(y1)*math.cos(y2)*math.sin((x2-x1)/2)**2)))
for feature in features:
 a=feature['attributes'];paths=feature.get('geometry',{}).get('paths',[])
 if a['ONEWAY'] not in [0,1,2] or any(x in (a['FUNCLASS'] or '') for x in ['Interstate','Freeway']) or a['TYPE'] in ['FWY','HWY','ALY'] or not a['FULLNAME'] or len(paths)!=1:continue
 path=paths[0];ids=[]
 for i,p in enumerate(path):
  # Endpoints are joined only by the source's node identifier; interior bends stay private to the arc.
  key=('node',a['FNODE']) if i==0 and a['FNODE'] else ('node',a['TNODE']) if i==len(path)-1 and a['TNODE'] else ('arc',a['OBJECTID'],i)
  ids.append(node(key,p,a['FULLNAME'].title()) if inside(p) else None)
 for i,(u,v) in enumerate(zip(ids,ids[1:])):
  if u is None or v is None or u==v:continue
  d=round(distance(nodes[u],nodes[v]),2)
  if d==0:continue
  if a['ONEWAY'] in [0,1]:edges.append([u,v,d])
  if a['ONEWAY'] in [0,2]:edges.append([v,u,d])
# Iterative Kosaraju retains only streets with routes in both directions to the rest of the city.
adj=[[] for _ in nodes];rev=[[] for _ in nodes]
for a,b,d in edges:adj[a].append(b);rev[b].append(a)
seen=set();order=[]
for start in range(len(nodes)):
 if start in seen:continue
 stack=[(start,False)]
 while stack:
  n,done=stack.pop()
  if done:order.append(n);continue
  if n in seen:continue
  seen.add(n);stack.append((n,True));stack.extend((v,False) for v in adj[n] if v not in seen)
seen=set();largest=[]
for start in reversed(order):
 if start in seen:continue
 group=[];stack=[start];seen.add(start)
 while stack:
  n=stack.pop();group.append(n)
  for v in rev[n]:
   if v not in seen:seen.add(v);stack.append(v)
 if len(group)>len(largest):largest=group
keep=set(largest);mapping={n:i for i,n in enumerate(sorted(keep))}
result={'bounds':BOUNDS,'nodes':[nodes[n] for n in sorted(keep)],'edges':[[mapping[a],mapping[b],d] for a,b,d in edges if a in keep and b in keep],'source':'City and County of Denver · Street Centerline','sourceUrl':BASE}
assert len(result['nodes'])>1762 and any('Irving' in n[2] for n in result['nodes'])
Path(__file__).resolve().parents[1].joinpath('examples/day-13-night-shift/lib/denver.json').write_text(json.dumps(result,separators=(',',':'))+'\n')
print(f"Retained {len(result['nodes'])} nodes and {len(result['edges'])} directed edges from {len(features)} centerlines.")
print('Irving Street longitude:',[n[0] for n in result['nodes'] if 'Irving' in n[2]][:3])
