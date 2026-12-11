"""Independent whole-manifest checks against source records and national geometry."""
import gzip,json,sqlite3,zlib,collections,hashlib
from pathlib import Path
from shapely import wkb
from shapely.geometry import Point
from shapely.ops import nearest_points
from pyproj import Geod
ROOT=Path(__file__).resolve().parents[1];BASE=ROOT/'examples/day-10-river-atlas/lib';CACHE=ROOT/'.harper/river-national'
def read(name):
 with gzip.open(BASE/(name+'.jsonl.gz'),'rt') as f:return {r['id']:r for r in map(json.loads,f)}
rivers=read('rivers');geometry=read('geometry');endpoints=read('endpoints');manifest=json.loads((BASE/'river-identities.json').read_text())
seen=set();methods=collections.Counter();country_groups=collections.Counter();geod=Geod(ellps='WGS84')
dbs={c:sqlite3.connect(f'file:{CACHE}/{c}-extents.sqlite?mode=ro',uri=True) for c in ['US','CA','MX']}
def distance_to_path(lon,lat,g):
 p=Point(lon,lat);q=nearest_points(p,g)[1];return abs(geod.inv(lon,lat,q.x,q.y)[2])
for group in manifest['groups']:
 ids=set(group['members']);assert ids<=rivers.keys();assert group['id'] in ids;assert not seen&ids;seen|=ids
 assert set(group['memberRoles'])==ids
 countries=set(c for i in ids for c in rivers[i]['countryCodes'])
 assert countries <= {'US','CA','MX'} and len(countries)<=2 and countries!={'CA','MX'}
 for c in countries:country_groups[c]+=1
 for link in group['evidence']:
  a,b=link['parent'],link['child'];assert a in ids and b in ids;method=link['method'];methods[method]+=1
  if method=='shared_official_identity':
   kind,source,ident=link['identity']
   if kind=='network':assert geometry[a].get('sourceUrl')==geometry[b].get('sourceUrl')==source and geometry[a].get('geometryId')==geometry[b].get('geometryId')==ident
   else:assert endpoints[a]['authority']==endpoints[b]['authority']==source and endpoints[a]['authorityId']==endpoints[b]['authorityId']==ident
  elif method in ['same_name_official_section_anchors','named_channel_two_ended_connection','official_channel_parent_anchors']:
   c,ident=geometry[a]['geometryId'].split(':',1)
   path=wkb.loads(zlib.decompress(dbs[c].execute('select geometry from extents where identity=?',(ident,)).fetchone()[0]))
   record=endpoints[b] if method in ['same_name_official_section_anchors','official_channel_parent_anchors'] or geometry[b]['status']!='derived' else geometry[b]
   prefixes=['source','mouth'] if record is endpoints.get(b) else ['upstream','downstream']
   errors=[distance_to_path(record[p+'Lon'],record[p+'Lat'],path) for p in prefixes]
   assert max(errors)<=link['toleranceM']*1.05,(a,b,errors)
   if method=='same_name_official_section_anchors':assert rivers[a]['name'].casefold()==rivers[b]['name'].casefold()
  elif method=='administrative_directed_sections':
   assert rivers[a]['name'].casefold()==rivers[b]['name'].casefold()
   assert rivers[a]['regionCode']!=rivers[b]['regionCode']
   ends=[]
   for i in [a,b]:
    c,key=geometry[i]['geometryId'].split(':',1)
    row=dbs[c].execute('select status,upLon,upLat,downLon,downLat from extents where identity=?',(key,)).fetchone()
    assert row[0]=='derived';ends.append(row[1:])
   downstream,upstream=ends
   gap=abs(geod.inv(upstream[2],upstream[3],downstream[0],downstream[1])[2])
   assert gap<=10,(a,b,gap)
   assert group['geometryOverride']['status']=='unresolved'
   assert group['overviewBasis']=='national_geometry'
  elif method=='documented_river_relationship':
   reviews=json.loads((ROOT/'scripts/data/day10-identity-reviews.json').read_text())
   assert any(l['parent']==a and l['child']==b and l['source']==link['source'] for l in reviews)
   assert link['note'] and link['source'].startswith('https://')
  else:raise AssertionError('Unreviewed method '+method)
 # A parent channel group retains the parent's geometry; it never steals a child's endpoints.
 if group['kind']=='parent_river' and geometry[group['id']]['status']!='derived':assert not group.get('geometryOverride',{}).get('upstreamLat')
assert manifest['sourceRecords']==len(rivers)==manifest['audit']['recordsEvaluated']
assert len(rivers)-len(seen)+len(manifest['groups'])==manifest['consolidatedEntries']
assert dict(methods)==manifest['audit']['methods']
# Cross-country/source identity coverage, and regression cases for distinct namesakes/tributaries.
lookup={i:g for g in manifest['groups'] for i in g['members']}
assert lookup['5079175']['id']==lookup['5079177']['id']==lookup['5079178']['id']=='5075323'
assert lookup['5774242']['id']==lookup['5784514']['id']=='5783909'
assert lookup['4682632']['id']==lookup['10172839']['id']
assert '4013157' not in lookup or lookup['4013157']['id']!=lookup['4682632']['id']
assert '5439584' not in lookup or lookup['5439584']['id']!=lookup['5439679']['id']
second=json.loads((BASE/'identity-review.json').read_text());baseline=json.loads((ROOT/'scripts/data/day10-identity-review-baseline.json').read_text())
assert len(second['records'])==1593 and {x['id'] for x in second['records']}==set(baseline['unresolvedIdentityIds'])
assert all(x['checks'] for x in second['records'])
assert set(manifest['unresolvedIdentityReasons'])==set(manifest['unresolvedIdentityIds'])
for link in second['links']:assert lookup[link['parent']]['id']==lookup[link['child']]['id']
report={'secondPassRecordsChecked':1593,'recordsChecked':len(rivers),'groupsChecked':len(manifest['groups']),'sourceRecordsGrouped':len(seen),'consolidatedEntries':manifest['consolidatedEntries'],'groupCountryMemberships':dict(country_groups),'evidenceMethodsChecked':dict(methods),'unresolvedCandidateRecords':manifest['audit']['unresolvedCandidateRecords'],'manifestSha256':hashlib.sha256((BASE/'river-identities.json').read_bytes()).hexdigest(),'passed':True}
(CACHE/'identity-qa.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report),flush=True)
