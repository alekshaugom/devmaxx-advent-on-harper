"""Build the complete selected GeoNames river categories for US/CA/MX (CC BY 4.0)."""
from datetime import datetime, timezone
import concurrent.futures, urllib.request, zipfile, io, json, hashlib, gzip, pathlib, time
ROOT=pathlib.Path(__file__).resolve().parent.parent
CACHE=ROOT/'.harper'/'river-downloads'; CACHE.mkdir(parents=True,exist_ok=True)
OUT=ROOT/'examples/day-10-river-atlas/lib'
COUNTRIES=['US','CA','MX']
def download(file):
 p=CACHE/file
 if not p.exists():
  for attempt in range(3):
   try:
    with urllib.request.urlopen('https://download.geonames.org/export/dump/'+file,timeout=90) as r:p.write_bytes(r.read())
    break
   except Exception:
    if attempt==2:raise
    time.sleep(2)
 return p.read_bytes()
def extract(cc):
 data=zipfile.ZipFile(io.BytesIO(download(cc+'.zip'))).read(cc+'.txt').decode()
 rows=[]
 for line in data.splitlines():
  f=line.split('\t')
  if f[7] not in {'STM','STMS','STMI','STMD','STMH','STMM','WTRC'}:continue
  rows.append(dict(id=int(f[0]),name=f[1],aliases=list(dict.fromkeys([f[2]]+f[3].split(','))),lat=float(f[4]),lon=float(f[5]),type=f[7],country=f[8],otherCountries=f[9],region=f[10]))
 return cc,rows
countries={}
for line in download('countryInfo.txt').decode().splitlines():
 if line and not line.startswith('#'):
  f=line.split('\t');countries[f[0]]=f[4]
regions={}
for line in download('admin1CodesASCII.txt').decode().splitlines():
 f=line.split('\t');regions[f[0]]=f[1]
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
 groups=dict(pool.map(extract,COUNTRIES))
 # Border rivers may have their reference point in an adjacent country.
 neighbors=dict(pool.map(extract,['GT','BZ']))
 for source,rows in neighbors.items():
  for r in rows:
   targets=[cc for cc in r['otherCountries'].split(',') if cc in COUNTRIES]
   if targets:groups[targets[0]].append(r)
selected=[]; coverage=[]; places={}
for cc in COUNTRIES:
 rows=groups[cc]
 picked=rows
 coverage.append(dict(code=cc,name=countries[cc],available=len(rows),included=len(picked)))
 for r in picked:
  code=r['region'] if r['country']==cc else '';  region_id=cc+'.'+code if code and code!='00' and cc+'.'+code in regions else ''
  region=regions.get(region_id,'')
  aliases=list(dict.fromkeys(a for a in r['aliases'] if a and a!=r['name']))
  memberships=[c for c in COUNTRIES if c==cc or c in r['otherCountries'].split(',')]
  record=dict(countryCodes=memberships,inUS='US' in memberships,inCA='CA' in memberships,inMX='MX' in memberships,id=str(r['id']),name=r['name'],aliases=aliases,countryCode=cc,country=countries[cc],regionCode=region_id,region=region,lat=r['lat'],lon=r['lon'])
  selected.append(record)
  for pid,name,kind in [('country:'+c,countries[c],'country') for c in memberships]+([('region:'+region_id,region,'region')] if region_id else []):
   if pid not in places:places[pid]=dict(id=pid,name=name,kind=kind,countryCode=pid.split(':')[1] if kind=='country' else cc,country=countries[pid.split(':')[1]] if kind=='country' else countries[cc],regionCode=region_id if kind=='region' else '',count=0)
   places[pid]['count']+=1
assert len({r['id'] for r in selected})==len(selected), 'Duplicate GeoNames IDs'
selected.sort(key=lambda r:int(r['id']))
raw=('\n'.join(json.dumps(r,ensure_ascii=False,separators=(',',':')) for r in selected)+'\n').encode()
OUT.mkdir(parents=True,exist_ok=True)
(OUT/'rivers.jsonl.gz').write_bytes(gzip.compress(raw,mtime=0))
(OUT/'places.json').write_text(json.dumps(list(places.values()),ensure_ascii=False,separators=(',',':')))
meta=dict(expandsVersions=[],version=hashlib.sha256(raw).hexdigest()[:16],records=len(selected),countries=len(COUNTRIES),regions=sum(p['kind']=='region' for p in places.values()),missingRegion=sum(not r['regionCode'] for r in selected),sourceBytes=len(raw),compressedBytes=(OUT/'rivers.jsonl.gz').stat().st_size,source='GeoNames',license='CC BY 4.0',retrieved=datetime.now(timezone.utc).date().isoformat(),selection='All STM, STMS, STMI, STMD, STMH, STMM and WTRC records from US, CA and MX, plus GT/BZ records with a supported secondary country. Country filters include secondary memberships; region is the reference record assignment. No sampling; not a census of every physical river.',coverage=coverage)
(OUT/'dataset.json').write_text(json.dumps(meta,indent=2))
print(json.dumps(meta,indent=2),flush=True)
