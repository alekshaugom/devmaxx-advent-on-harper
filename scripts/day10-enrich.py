"""Build source-attributed endpoints for the entire directory; never infer missing endpoints.
Inputs: official GNIS national TXT zip and a cached Wikidata SPARQL result.
Every directory record is evaluated. No name-only, nearest-river or town substitutions.
"""
from pathlib import Path
from datetime import datetime, timezone
import csv, gzip, hashlib, io, json, math, re, unicodedata, zipfile
from collections import defaultdict, Counter
ROOT=Path(__file__).resolve().parent.parent
CACHE=ROOT/'.harper/river-enrichment'
OUT=ROOT/'examples/day-10-river-atlas/lib'
GNIS_URL='https://prd-tnm.s3.amazonaws.com/StagedProducts/GeographicNames/DomesticNames/DomesticNames_National_Text.zip'
def normalized(value):
 return ''.join(c for c in unicodedata.normalize('NFKD',value).casefold() if c.isalnum())
def valid(point):
 return point is not None and all(math.isfinite(x) for x in point) and -90<=point[0]<=90 and -180<=point[1]<=180 and point!=(0,0)
def distance(a,b):
 # Haversine distance in metres. GNIS NAD83 and GeoNames WGS84 are not silently conflated.
 p1,p2=map(math.radians,[a[0],b[0]]);dp=p2-p1;dl=math.radians(b[1]-a[1])
 return 6371008.8*2*math.asin(min(1,math.sqrt(math.sin(dp/2)**2+math.cos(p1)*math.cos(p2)*math.sin(dl/2)**2)))
def coordinate(row,prefix):
 try:p=(float(row[prefix+'_lat_dec']),float(row[prefix+'_long_dec']))
 except (KeyError,ValueError):return None
 return p if valid(p) else None

def build():
 grid=defaultdict(list); gnis={}
 with zipfile.ZipFile(CACHE/'gnis-national.zip') as z:
  with io.TextIOWrapper(z.open('Text/DomesticNames_National.txt'),encoding='utf-8-sig') as f:
   for row in csv.DictReader(f,delimiter='|'):
    if row['feature_class']!='Stream':continue
    source=coordinate(row,'source');mouth=coordinate(row,'prim')
    if not source and not mouth:continue
    item={'id':row['feature_id'],'name':row['feature_name'],'source':source,'mouth':mouth}
    gnis[item['id']]=item
    for point in {p for p in [source,mouth] if p}:
     grid[(normalized(item['name']),math.floor(point[0]*100),math.floor(point[1]*100))].append(item['id'])
 wd=defaultdict(lambda:defaultdict(list))
 wdfile=CACHE/'wikidata-endpoints.json'
 if wdfile.exists():
  for row in json.loads(wdfile.read_text())['results']['bindings']:
   match=re.fullmatch(r'Point\(([-+\d.eE]+) ([-+\d.eE]+)\)',row['coord']['value'])
   if not match:continue
   point=(float(match[2]),float(match[1]))
   if not valid(point):continue
   wd[row['geonames']['value']][row['kind']['value']].append((point,row['river']['value'],row.get('destination',{}).get('value')))
 coverage=defaultdict(Counter);output=[];ambiguous=0;conflicts=0;coincident=0
 for river in map(json.loads,gzip.open(OUT/'rivers.jsonl.gz','rt')):
  cc=river['countryCode'];coverage[cc]['total']+=1
  record={'id':river['id']}; candidates={}
  if cc=='US':
   latcell,loncell=math.floor(river['lat']*100),math.floor(river['lon']*100)
   ids=set()
   for name in {normalized(n) for n in [river['name']]+river['aliases']}:
    for a in range(latcell-1,latcell+2):
     for b in range(loncell-1,loncell+2):ids.update(grid.get((name,a,b),[]))
   for id in ids:
    g=gnis[id];d=min(distance((river['lat'],river['lon']),p) for p in [g['source'],g['mouth']] if p)
    if d<=50:candidates[id]=d
   if len(candidates)==1:
    id,d=next(iter(candidates.items()));g=gnis[id]
    record.update(authority='USGS GNIS',authorityId=id,sourceUrl='https://edits.nationalmap.gov/apps/gaz-domestic/public/search/names/'+id,datum='NAD83',matchMethod='Unique normalized name + reference point within 50 m of a GNIS endpoint',matchDistanceM=round(d,2))
    for kind in ['source','mouth']:
     if g[kind]:record[kind+'Lat'],record[kind+'Lon']=g[kind]
   elif len(candidates)>1:ambiguous+=1
  # Prefer a coherent GNIS record. Do not combine providers' competing definitions.
  if 'authority' not in record and river['id'] in wd:
   entries=wd[river['id']]
   entities={e[1] for rows in entries.values() for e in rows}
   if len(entities)==1:
    record.update(authority='Wikidata',authorityId=next(iter(entities)).rsplit('/',1)[-1],sourceUrl=next(iter(entities)).replace('http:','https:'),datum='WGS84',matchMethod='Explicit GeoNames ID and source/mouth coordinate statements')
    for kind,rows in entries.items():
     points={p for p,_,_ in rows}
     if len(points)!=1:
      conflicts+=1;continue
     point=next(iter(points));record[kind+'Lat'],record[kind+'Lon']=point
     if kind=='mouth':
      destinations={d for _,_,d in rows if d}
      if len(destinations)==1:record['receivingUrl']=next(iter(destinations)).replace('http:','https:')
   else:conflicts+=1
  if 'sourceLat' in record and 'mouthLat' in record and distance((record['sourceLat'],record['sourceLon']),(record['mouthLat'],record['mouthLon'])) < 1:
   # Identical endpoints do not provide evidence of a river's extent.
   del record['sourceLat'];del record['sourceLon'];coincident+=1
   record['qualityNote']='Source and mouth coincide in the provider record; source coordinate withheld.'
  source='sourceLat' in record;mouth='mouthLat' in record
  status='both' if source and mouth else 'sourceOnly' if source else 'mouthOnly' if mouth else 'unavailable'
  coverage[cc][status]+=1
  if source or mouth:
   record['status']=status;output.append(record)
 output.sort(key=lambda r:int(r['id']))
 raw=('\n'.join(json.dumps(r,ensure_ascii=False,separators=(',',':')) for r in output)+'\n').encode()
 (OUT/'endpoints.jsonl.gz').write_bytes(gzip.compress(raw,mtime=0))
 report={'version':hashlib.sha256(raw).hexdigest()[:16],'datasetVersion':json.loads((OUT/'dataset.json').read_text())['version'],'retrieved':datetime.now(timezone.utc).date().isoformat(),'records':len(output),'evaluated':sum(c['total'] for c in coverage.values()),'coverage':dict(coverage),'ambiguousGnisMatchesExcluded':ambiguous,'conflictingWikidataEndpointsExcluded':conflicts,'coincidentSourcesWithheld':coincident,'sources':[{'name':'USGS GNIS','url':GNIS_URL,'license':'Public domain','sha256':hashlib.sha256((CACHE/'gnis-national.zip').read_bytes()).hexdigest()}],'method':'GNIS: unique normalized name/alias and <=50 m from a source or mouth; original NAD83 coordinates retained. Wikidata: explicit GeoNames IDs and endpoint-qualified coordinates only. No guessed towns, river-network endpoints, centroid substitutions or name-only matches. Multiple candidates and conflicting endpoint statements are excluded.'}
 if wdfile.exists():report['sources'].append({'name':'Wikidata','url':'https://query.wikidata.org/','license':'CC0','sha256':hashlib.sha256(wdfile.read_bytes()).hexdigest()})
 (OUT/'endpoint-coverage.json').write_text(json.dumps(report,indent=2)+'\n')
 print(json.dumps(report,indent=2))
if __name__=='__main__':build()
