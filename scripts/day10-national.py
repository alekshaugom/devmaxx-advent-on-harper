"""Checkpointed national hydrography ingestion. Raw downloads are temporary.

Uses official NHDPlus HR regional GDBs and Canadian NHN work units. Keeps
source flow direction and junction identities; never invents missing endpoints.
Run with .harper/river-venv/bin/python scripts/day10-national.py US|CA.
"""
import io
import concurrent.futures, hashlib, json, os, re, shutil, sqlite3, sys, time, urllib.request, zipfile, zlib
from pathlib import Path
import fiona
from shapely.geometry import shape
from pyproj import Transformer

ROOT=Path(__file__).resolve().parent.parent
CACHE=ROOT/'.harper/river-national'
CACHE.mkdir(exist_ok=True,parents=True)

def connect(country):
    db=sqlite3.connect(CACHE/f'{country}.sqlite',timeout=120)
    db.executescript('''PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL;
    CREATE TABLE IF NOT EXISTS batches (id TEXT PRIMARY KEY, url TEXT, sha256 TEXT, records INTEGER, named INTEGER, completed TEXT);
    CREATE TABLE IF NOT EXISTS edges (id TEXT PRIMARY KEY, batch TEXT, identity TEXT, name TEXT, aliases TEXT, upstream TEXT, downstream TEXT, direction INTEGER, priority INTEGER, length REAL, geometry BLOB);
    CREATE INDEX IF NOT EXISTS edges_identity ON edges(identity);
    CREATE TABLE IF NOT EXISTS flow (seq INTEGER PRIMARY KEY, next INTEGER, edge TEXT, divergence INTEGER, path INTEGER);
    CREATE TABLE IF NOT EXISTS errors (id TEXT PRIMARY KEY, error TEXT, attempted TEXT);
    ''')
    return db

class RangeReader(io.RawIOBase):
    """Seekable official S3 archive, fetching only needed compressed byte ranges."""
    def __init__(self,url,size):self.url=url;self.size=size;self.pos=0;self.block=None;self.start=0;self.transferred=0;self.prefetch=4*1024*1024
    def seekable(self):return True
    def readable(self):return True
    def tell(self):return self.pos
    def seek(self,offset,whence=0):
        self.pos=offset if whence==0 else self.pos+offset if whence==1 else self.size+offset
        return self.pos
    def read(self,n=-1):
        if n<0:n=self.size-self.pos
        n=min(n,self.size-self.pos)
        if not n:return b''
        if self.block is None or not (self.start<=self.pos and self.pos+n<=self.start+len(self.block)):
            start=self.pos;end=min(self.size-1,start+max(n,self.prefetch)-1)
            request=urllib.request.Request(self.url,headers={'Range':f'bytes={start}-{end}'})
            for attempt in range(4):
                try:
                    with urllib.request.urlopen(request,timeout=120) as response:
                        if response.status!=206:raise ValueError('Source did not honor bounded range request')
                        data=response.read()
                    if len(data)!=end-start+1:raise ValueError('Incomplete archive range')
                    break
                except Exception:
                    if attempt==3:raise
                    time.sleep(2**attempt)
            self.block=data;self.start=start;self.transferred+=len(data)
        out=self.block[self.pos-self.start:self.pos-self.start+n];self.pos+=len(out);return out

def fetch_us(item):
    url='https://prd-tnm.s3.amazonaws.com/'+item['key'];ident=url.split('/')[-1]
    folder=CACHE/'tmp-US'/ident.removesuffix('.zip');folder.mkdir(parents=True,exist_ok=True)
    if shutil.disk_usage(CACHE).free<3*1024**3:raise RuntimeError('Insufficient free disk for safe bounded batch: '+ident)
    provenance=CACHE/'provenance'/f'{ident}.json'
    if provenance.exists():
        previous=json.loads(provenance.read_text());check=hashlib.sha256()
        try:
            if previous['url']!=url or previous['archiveBytes']!=item['bytes']:raise ValueError('Changed source')
            for entry in previous['selectedFiles']:
                path=folder/entry['name']
                if path.stat().st_size!=entry['bytes']:raise ValueError('Incomplete cached member')
                check.update(entry['name'].encode())
                with path.open('rb') as stream:
                    for chunk in iter(lambda:stream.read(1024*1024),b''):check.update(chunk)
            if check.hexdigest()==previous['selectedContentSHA256']:
                return ident,url,folder,next(folder.rglob('*.gdb')),check.hexdigest()
        except (OSError,ValueError):pass
    reader=RangeReader(url,item['bytes']);digest=hashlib.sha256();entries=[]
    try:
        with zipfile.ZipFile(reader) as archive:
            def extract(entry):
                if shutil.disk_usage(CACHE).free<entry.file_size+2*1024**3:raise RuntimeError('Insufficient free disk for selected network layer')
                archive.extract(entry,folder)
                digest.update(entry.filename.encode())
                with (folder/entry.filename).open('rb') as stream:
                    for chunk in iter(lambda:stream.read(1024*1024),b''):digest.update(chunk)
                entries.append({'name':entry.filename,'crc32':entry.CRC,'bytes':entry.file_size})
            for entry in archive.infolist():
                stem=Path(entry.filename).name.split('.')[0]
                if stem in {f'a{i:08x}' for i in range(1,9)} or Path(entry.filename).name in ('gdb','timestamps'):extract(entry)
            gdb=next(folder.rglob('*.gdb'))
            with fiona.open(gdb,layer='GDB_SystemCatalog',LIST_ALL_TABLES='YES') as cat:
                stems={f'a{int(r.id):08x}' for r in cat if r['properties']['Name'] in ('NHDFlowline','NHDPlusFlowlineVAA')}
            if len(stems)!=2:raise ValueError('Missing required US network layers')
            for entry in archive.infolist():
                if Path(entry.filename).name.split('.')[0] in stems and not entry.filename.endswith(('.atx','.spx')):extract(entry)
        (CACHE/'provenance').mkdir(exist_ok=True)
        (CACHE/'provenance'/f'{ident}.json').write_text(json.dumps({'url':url,'archiveBytes':item['bytes'],'transferredBytes':reader.transferred,'selectedFiles':entries,'selectedContentSHA256':digest.hexdigest()}))
        return ident,url,folder,gdb,digest.hexdigest()
    except Exception:
        shutil.rmtree(folder,ignore_errors=True);raise

def fetch_ca(item):
    url=item['url'];ident=url.split('/')[-1]
    folder=CACHE/'tmp-CA'/ident.removesuffix('.zip');folder.mkdir(parents=True,exist_ok=True)
    provenance=CACHE/'provenance'/f'{ident}.json'
    if provenance.exists():
        previous=json.loads(provenance.read_text());check=hashlib.sha256()
        try:
            for entry in previous['selectedFiles']:
                path=folder/entry['name']
                if path.stat().st_size!=entry['bytes']:raise ValueError('Incomplete cached member')
                check.update(entry['name'].encode())
                with path.open('rb') as stream:
                    for chunk in iter(lambda:stream.read(1024*1024),b''):check.update(chunk)
            if check.hexdigest()==previous['selectedContentSHA256']:return ident,url,folder,folder,check.hexdigest()
        except (OSError,ValueError):pass
    with urllib.request.urlopen(urllib.request.Request(url,headers={'Range':'bytes=0-0'}),timeout=120) as response:
        if response.status!=206:raise ValueError('NHN archive does not support bounded reads')
        size=int(response.headers['Content-Range'].split('/')[-1])
    digest=hashlib.sha256();entries=[];reader=RangeReader(url,size);reader.prefetch=65536
    try:
        with zipfile.ZipFile(reader) as archive:
            files=[e for e in archive.infolist() if '_HN_NLFLOW_' in e.filename.upper() and Path(e.filename).suffix.lower() in ('.shp','.shx','.dbf','.prj')]
            if not files:
                # Some official coastal/island work units genuinely contain
                # only a boundary, shoreline and junctions. Verify and retain
                # every small archive member as evidence of the absent layer.
                if size>5*1024*1024 or not any('WORKUNIT_LIMIT' in e.filename.upper() and e.filename.lower().endswith('.shp') for e in archive.infolist()):
                    raise ValueError('Missing NHN flowline layer without a recognized empty work unit')
                for entry in archive.infolist():
                    if entry.is_dir():continue
                    if Path(entry.filename).is_absolute() or '..' in Path(entry.filename).parts:raise ValueError('Unsafe archive member path')
                    data=archive.read(entry);path=folder/entry.filename;path.parent.mkdir(parents=True,exist_ok=True);path.write_bytes(data)
                    digest.update(entry.filename.encode());digest.update(data)
                    entries.append({'name':entry.filename,'crc32':entry.CRC,'bytes':entry.file_size})
                (folder/'unnamed.json').write_text(json.dumps({'records':0,'reason':'Published work unit contains no flowline layer'}))
            elif len(files)!=4:raise ValueError('Missing NHN flowline shapefile members')
            files.sort(key=lambda e: not e.filename.lower().endswith('.dbf'))
            for entry in files:
                reader.prefetch=min(4*1024*1024,max(65536,entry.compress_size+1024))
                if shutil.disk_usage(CACHE).free<entry.file_size+2*1024**3:raise RuntimeError('Insufficient free disk for NHN network layer')
                archive.extract(entry,folder);digest.update(entry.filename.encode())
                with (folder/entry.filename).open('rb') as stream:
                    for chunk in iter(lambda:stream.read(1024*1024),b''):digest.update(chunk)
                entries.append({'name':entry.filename,'crc32':entry.CRC,'bytes':entry.file_size})
                if entry.filename.lower().endswith('.dbf'):
                    import shapefile
                    metadata=shapefile.Reader(dbf=str(folder/entry.filename),encoding='cp1252')
                    has_names=any(any(str(v).strip().lower() not in ('','unknown','inconnu','none','sans objet') for v in r) for r in metadata.iterRecords(fields=['NAME_1','NAME_2']))
                    if not has_names:
                        (folder/'unnamed.json').write_text(json.dumps({'records':metadata.numRecords}))
                        break
        (CACHE/'provenance').mkdir(exist_ok=True)
        (CACHE/'provenance'/f'{ident}.json').write_text(json.dumps({'url':url,'archiveBytes':size,'transferredBytes':reader.transferred,'selectedFiles':entries,'selectedContentSHA256':digest.hexdigest()}))
        return ident,url,folder,folder,digest.hexdigest()
    except Exception:
        shutil.rmtree(folder,ignore_errors=True);raise

def fetch(item, country):
    if country=='US':return fetch_us(item)
    if country=='CA':return fetch_ca(item)
    url=item.get('url') or 'https://prd-tnm.s3.amazonaws.com/'+item['key']
    ident=url.split('/')[-1]
    folder=CACHE/f'tmp-{country}'/ident.removesuffix('.zip');folder.mkdir(parents=True,exist_ok=True)
    target=folder/'source.zip'
    # Reserve capacity for the database, extraction and other local projects.
    required=max(item.get('bytes',0)*2,512*1024**2)+2*1024**3
    if shutil.disk_usage(CACHE).free<required:raise RuntimeError('Insufficient free disk for safe bounded batch: '+ident)
    digest=hashlib.sha256()
    try:
        if country=='MX':
            with urllib.request.urlopen(urllib.request.Request(url,headers={'Range':'bytes=0-0'}),timeout=90) as response:
                if response.status!=206:raise ValueError('Mexico archive does not support bounded downloads')
                size=int(response.headers['Content-Range'].split('/')[-1])
            if shutil.disk_usage(CACHE).free<size*3+2*1024**3:raise RuntimeError('Insufficient free disk for Mexico region')
            with target.open('wb') as out:out.truncate(size)
            def chunk(start):
                end=min(size-1,start+4*1024*1024-1)
                for attempt in range(4):
                    try:
                        with urllib.request.urlopen(urllib.request.Request(url,headers={'Range':f'bytes={start}-{end}'}),timeout=180) as response:data=response.read()
                        if len(data)!=end-start+1:raise ValueError('Incomplete Mexico archive range')
                        with target.open('r+b') as out:out.seek(start);out.write(data)
                        return
                    except Exception:
                        if attempt==3:raise
                        time.sleep(2**attempt)
            with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:list(pool.map(chunk,range(0,size,4*1024*1024)))
            with target.open('rb') as stream:
                for chunk in iter(lambda:stream.read(1024*1024),b''):digest.update(chunk)
        else:
            with urllib.request.urlopen(url,timeout=180) as response,target.open('wb') as out:
                for chunk in iter(lambda:response.read(1024*1024),b''):
                    out.write(chunk);digest.update(chunk)
        if item.get('bytes') and target.stat().st_size!=item['bytes']:raise ValueError('Download size differs from official inventory')
        with zipfile.ZipFile(target) as z: z.infolist()
        return ident,url,folder,target,digest.hexdigest()
    except Exception:
        shutil.rmtree(folder,ignore_errors=True);raise

def extract_us(target, folder):
    # Extract the system catalogue first, then only the three required tables.
    # Avoid unpacking catchments and dozens of raster-attribute tables.
    with zipfile.ZipFile(target) as z:
        for entry in z.infolist():
            stem=Path(entry.filename).name.split('.')[0]
            if stem in {f'a{i:08x}' for i in range(1,9)} or Path(entry.filename).name in ('gdb','timestamps'):
                z.extract(entry,folder)
        gdb=next(folder.rglob('*.gdb'))
        with fiona.open(gdb,layer='GDB_SystemCatalog',LIST_ALL_TABLES='YES') as cat:
            stems={f'a{int(r.id):08x}' for r in cat if r['properties']['Name'] in ('NHDFlowline','NHDPlusFlowlineVAA','NHDPlusFlow')}
        if len(stems)!=3:raise ValueError('Missing required US network layers')
        for entry in z.infolist():
            if Path(entry.filename).name.split('.')[0] in stems:z.extract(entry,folder)
    return gdb

class CaseProperties(dict):
    def __init__(self,values):super().__init__((k.lower(),v) for k,v in values.items())
    def __getitem__(self,key):return super().__getitem__(key.lower())
    def get(self,key,default=None):return super().get(key.lower(),default)

def fields_for(gdb,layer,wanted):
    with fiona.open(gdb,layer=layer) as source:
        return [name for name in source.schema['properties'] if name.lower() in {v.lower() for v in wanted}]

def us(db,target,folder,batch):
    gdb=target if target.is_dir() else extract_us(target,folder); named={};count=0
    with fiona.open(gdb,layer='NHDFlowline',include_fields=fields_for(gdb,'NHDFlowline',['FType','NHDPlusID','GNIS_ID','GNIS_Name','FlowDir','LengthKM'])) as src:
        transform=Transformer.from_crs(src.crs,'EPSG:4326',always_xy=True)
        from shapely.ops import transform as project
        for r in src.filter(where="GNIS_Name <> ''"):
            p=CaseProperties(r['properties'])
            if p['FType'] not in (334,336,460,558) or not r['geometry']:continue
            ident=str(int(p['NHDPlusID'])); gn=str(p['GNIS_ID'] or '').lstrip('0')
            if not gn:continue
            geom=project(transform.transform,shape(r['geometry'])).simplify(0.00001,preserve_topology=True)
            named[ident]=(gn,p['GNIS_Name'],int(p['FlowDir'] or 0),float(p['LengthKM'] or 0),zlib.compress(geom.wkb))
    rows=[]; edges=[]
    with fiona.open(gdb,layer='NHDPlusFlowlineVAA',include_fields=fields_for(gdb,'NHDPlusFlowlineVAA',['NHDPlusID','HydroSeq','DnHydroSeq','Divergence','LevelPathI','FromNode','ToNode'])) as src:
        for r in src:
            p=CaseProperties(r['properties']); seq=int(p['HydroSeq'] or 0)
            if not seq:continue
            ident=str(int(p['NHDPlusID'])); count+=1
            rows.append((seq,int(p['DnHydroSeq'] or 0),ident,int(p['Divergence'] or 0),int(p['LevelPathI'] or 0)))
            if ident in named:
                gn,name,direction,length,geom=named.pop(ident)
                edges.append((ident,batch,gn,name,'[]',str(int(p['FromNode'] or 0)),str(int(p['ToNode'] or 0)),direction,int(p['Divergence'] or 0),length,geom))
            if len(rows)>=10000:
                db.executemany('INSERT OR REPLACE INTO flow VALUES (?,?,?,?,?)',rows);rows=[]
    db.executemany('INSERT OR REPLACE INTO flow VALUES (?,?,?,?,?)',rows)
    # Keep named segments outside VAA too. Unknown direction must be audited,
    # not silently dropped (the South Platte confluence is one such segment).
    for ident,(gn,name,direction,length,geom) in named.items():
        edges.append((ident,batch,gn,name,'[]','','',direction,0,length,geom))
    db.executemany('INSERT OR REPLACE INTO edges VALUES (?,?,?,?,?,?,?,?,?,?,?)',edges)
    return count,len(edges)

def ca(db,target,folder,batch):
    if (folder/'unnamed.json').exists():return json.loads((folder/'unnamed.json').read_text())['records'],0
    if not target.is_dir():
        with zipfile.ZipFile(target) as z:
            files=[x for x in z.namelist() if '_HN_NLFLOW_' in x.upper()]
            for x in files:z.extract(x,folder)
    shp=next(folder.rglob('*NLFLOW*.shp'),None)
    if not shp:raise ValueError('No NHN network flowline layer')
    count=0;edges=[]
    from shapely.ops import transform as project
    import shapefile
    with fiona.open(shp,encoding='cp1252') as src:
        transform=Transformer.from_crs(src.crs,'EPSG:4326',always_xy=True)
    # Read names before geometry. Most northern work units contain hundreds of
    # thousands of unnamed lines; decoding those geometries cannot aid a match.
    with shapefile.Reader(str(shp),encoding='cp1252') as src:
        count=src.numRecords
        for metadata in src.iterRecords(fields=['NAME_1','NAME_2']):
            names=[v for v in metadata if v and v.lower() not in ('unknown','inconnu','none','sans objet')]
            if not names:continue
            p=CaseProperties(src.record(metadata.oid).as_dict())
            geometry=src.shape(metadata.oid)
            if not geometry.points:continue
            # NAMEID is the official geographic-name identifier, not the segment NID.
            identity=str(p.get('NAMEID_1') or p.get('NAMEID_2') or names[0])
            if identity in ('-1','-2','0'):identity=names[0]
            geom=project(transform.transform,shape(geometry.__geo_interface__)).simplify(0.00001,preserve_topology=True)
            edges.append((p['NID'],batch,identity,names[0],json.dumps(names[1:]),p['FROM_JUNCT'],p['TO_JUNCT'],int(p['DIRECTION']),int(p['PRIORITY']),float(geom.length),zlib.compress(geom.wkb)))
    db.executemany('INSERT OR REPLACE INTO edges VALUES (?,?,?,?,?,?,?,?,?,?,?)',edges)
    return count,len(edges)

def mx(db,target,folder,batch):
    import shapefile
    from shapely.geometry import LineString,Point
    db.executescript("""CREATE TABLE IF NOT EXISTS labels (id TEXT PRIMARY KEY,batch TEXT,name TEXT,kind TEXT,lon REAL,lat REAL);
    CREATE TABLE IF NOT EXISTS mx_network (id TEXT PRIMARY KEY,batch TEXT,subbasin TEXT,direction INTEGER,enabled INTEGER,level INTEGER,upstream TEXT,downstream TEXT,geometry BLOB);
    """)
    count=0;labels=0
    with zipfile.ZipFile(target) as z:
        for entry in z.namelist():
            if not entry.lower().endswith(('_hl.shp','_to.shp')):continue
            reader=shapefile.Reader(shp=io.BytesIO(z.read(entry)),shx=io.BytesIO(z.read(entry[:-3]+'shx')),dbf=io.BytesIO(z.read(entry[:-3]+'dbf')),encoding='cp1252')
            if entry.lower().endswith('_hl.shp') and not {'ID','CVE_SUBC','FLOWDIR','ENABLED','LEVEL_1'}.issubset({f[0] for f in reader.fields}):
                raise ValueError('Unrecognized Mexican flowline schema: '+entry)
            rows=[]
            for sr in reader.iterShapeRecords():
                p=sr.record.as_dict();points=sr.shape.points
                if not points:continue
                if entry.lower().endswith('_hl.shp'):
                    count+=1
                    # Preserve the published GRS80 coordinates; no fabricated datum transformation.
                    geom=shape(sr.shape.__geo_interface__).simplify(0.00001,preserve_topology=True)
                    node=lambda xy:','.join(f'{v:.7f}' for v in xy[:2])
                    rows.append((str(p.get('ID')),batch,p.get('CVE_SUBC'),p.get('FLOWDIR'),p.get('ENABLED'),p.get('LEVEL_1'),node(points[0]),node(points[-1]),zlib.compress(geom.wkb)))
                else:
                    kind=p.get('TERMINO_GE','').upper()
                    if kind not in ('RÍO','RIO','ARROYO','CORRIENTE DE AGUA'):continue
                    name=p.get('NOMBRE_COM') or p.get('NOMBRE')
                    if not name or name=='NINGUNO':continue
                    labels+=1;rows.append((str(p.get('IDENTIFICA') or p.get('GEOMETRIA_')),batch,name,kind,points[0][0],points[0][1]))
            if entry.lower().endswith('_hl.shp'):db.executemany('INSERT OR REPLACE INTO mx_network VALUES (?,?,?,?,?,?,?,?,?)',rows)
            else:db.executemany('INSERT OR REPLACE INTO labels VALUES (?,?,?,?,?,?)',rows)
    return count,labels

def run(country):
    db=connect(country)
    inventory=json.loads((CACHE/('us-inventory.json' if country=='US' else 'ca-inventory.json' if country=='CA' else 'mx-inventory.json')).read_text())
    if country=='MX':
        inventory=[{'url':i['data']['data']['url_region'],'region':i['region']} for i in inventory if i.get('data',{}).get('data',{}).get('url_region')]
        inventory=list({i['url']:i for i in inventory}.values())
        inventory.sort(key=lambda i:(i['region']!='RH12',i['region']))
    if country=='CA':inventory=[i for i in inventory if i['url'].endswith('_shp_en.zip')]
    if country=='US':
        inventory=[i for i in inventory if i['key'].endswith('.zip')]
        inventory.sort(key=lambda i:(0 if '_1019_' in i['key'] else 1 if '_1018_' in i['key'] else 2 if '_1020_' in i['key'] else 3,i['key']))
    done={r[0] for r in db.execute('SELECT id FROM batches')}
    todo=[i for i in inventory if (i.get('url') or i['key']).split('/')[-1] not in done]
    print(country,'remaining',len(todo),'of',len(inventory),flush=True)
    # Bounded downloads overlap remote archive latency; database writes stay serial.
    workers=12 if country=='US' else 4 if country=='MX' else 48
    def fetch_retry(item):
        for attempt in range(4):
            try:return fetch(item,country)
            except (OSError,ConnectionError) as exc:
                if attempt==3:raise
                time.sleep(2**attempt)
    with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as pool:
        pending={};iterator=iter(todo)
        def submit():
            try:
                item=next(iterator);pending[pool.submit(fetch_retry,item)]=item
            except StopIteration:pass
        for _ in range(workers):submit()
        while pending:
            future=next(concurrent.futures.as_completed(pending));item=pending.pop(future);folder=None
            ident=(item.get('url') or item['key']).split('/')[-1]
            try:
                ident,url,folder,target,digest=future.result()
                with db:
                    n,k={'US':us,'CA':ca,'MX':mx}[country](db,target,folder,ident)
                    db.execute('INSERT OR REPLACE INTO batches VALUES (?,?,?,?,?,datetime("now"))',(ident,url,digest,n,k))
                    db.execute('DELETE FROM errors WHERE id=?',(ident,))
                print(country,ident,'network',n,'named',k,'done',db.execute('SELECT count(*) FROM batches').fetchone()[0],flush=True)
            except Exception as exc:
                db.rollback()
                with db:db.execute('INSERT OR REPLACE INTO errors VALUES (?,?,datetime("now"))',(ident,str(exc)))
                print(country,'ERROR',ident,str(exc),flush=True)
                if 'Insufficient free disk' in str(exc):raise
            finally:
                if folder:shutil.rmtree(folder,ignore_errors=True)
            submit()
    db.execute('PRAGMA wal_checkpoint(TRUNCATE)')
    print(country,'COMPLETE',list(db.execute('SELECT count(*),sum(records),sum(named) FROM batches')),flush=True)
if __name__=='__main__':run(sys.argv[1])
