"""Fetch only named-watercourse/coast/lake layers from INEGI's national archive."""
import concurrent.futures,hashlib,importlib.util,json,os,struct,threading,time,urllib.request,zipfile,zlib
from pathlib import Path
s=importlib.util.spec_from_file_location('national',Path(__file__).with_name('day10-national.py'));n=importlib.util.module_from_spec(s);s.loader.exec_module(n)
CACHE=n.CACHE;folder=CACHE/'mx-topo';folder.mkdir(exist_ok=True)
inventory=CACHE/'mx-topo-inventory.json'
if not inventory.exists():
    api='https://www.inegi.org.mx/app/api/productos/interna_v2/ficha/datos?upc=794551091968&lang=false'
    with urllib.request.urlopen(api,timeout=90) as response:product=json.load(response)
    (CACHE/'mx-topo-product.json').write_text(json.dumps(product))
    formats=product['info']['generales']['formatos']
    path=next(f['url']['valor'] for f in formats if f['extension']=='SHP')
    url='https://www.inegi.org.mx'+path
    with urllib.request.urlopen(urllib.request.Request(url,headers={'Range':'bytes=0-0'}),timeout=90) as response:
        if response.status!=206:raise ValueError('Archive must support byte ranges')
        size=int(response.headers['Content-Range'].split('/')[-1])
    inventory.write_text(json.dumps({'url':url,'bytes':size,'productApi':api}))
meta=json.loads(inventory.read_text());url=meta['url']
def get(start,end):
    for attempt in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url,headers={'Range':f'bytes={start}-{end}'}),timeout=180) as r:
                if r.status!=206:raise ValueError('Source must honor exact archive ranges')
                data=r.read()
            if len(data)!=end-start+1:raise ValueError('Incomplete range')
            return data
        except Exception:
            if attempt==3:raise
            time.sleep(2**attempt)
reader=n.RangeReader(url,meta['bytes']);archive=zipfile.ZipFile(reader)
entries=[];digest=hashlib.sha256()
for entry in archive.infolist():
    if Path(entry.filename).stem not in ('corriente_ag250_l','cuerpo_agua250_a','linea_costa250_l','enlace_fluvi250_l') or Path(entry.filename).suffix not in ('.shp','.shx','.dbf','.prj'):continue
    target=folder/entry.filename;target.parent.mkdir(parents=True,exist_ok=True)
    valid=False
    if target.exists() and target.stat().st_size==entry.file_size:
        crc=0
        with target.open('rb') as source:
            for block in iter(lambda:source.read(4*1024*1024),b''):crc=zlib.crc32(block,crc)
        valid=crc==entry.CRC
    if not valid:
        header=struct.unpack('<4s5H3I2H',get(entry.header_offset,entry.header_offset+29))
        if header[0]!=b'PK\x03\x04' or header[2]&1:raise ValueError('Unexpected or encrypted member')
        start=entry.header_offset+30+header[9]+header[10]
        compressed=target.with_suffix(target.suffix+'.compressed');checkpoint=compressed.with_suffix('.blocks.json')
        done=set(json.loads(checkpoint.read_text())) if checkpoint.exists() and compressed.exists() else set()
        if not compressed.exists():
            with compressed.open('wb') as out:out.truncate(entry.compress_size)
        lock=threading.Lock()
        offsets=[i for i in range(0,entry.compress_size,4*1024*1024) if i not in done]
        def fetch(offset):
            end=min(entry.compress_size,offset+4*1024*1024)
            data=get(start+offset,start+end-1)
            with compressed.open('r+b') as out:out.seek(offset);out.write(data)
            with lock:
                done.add(offset);tmp=checkpoint.with_suffix('.tmp');tmp.write_text(json.dumps(sorted(done)));tmp.replace(checkpoint)
        print('Fetching selected layer',target.name,'compressed bytes',entry.compress_size,'remaining blocks',len(offsets),flush=True)
        with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:list(pool.map(fetch,offsets))
        partial=target.with_suffix(target.suffix+'.partial');crc=0;size=0
        decoder=zlib.decompressobj(-15) if entry.compress_type==zipfile.ZIP_DEFLATED else None
        if entry.compress_type not in (zipfile.ZIP_DEFLATED,zipfile.ZIP_STORED):raise ValueError('Unsupported ZIP compression')
        with compressed.open('rb') as source,partial.open('wb') as out:
            for block in iter(lambda:source.read(4*1024*1024),b''):
                data=decoder.decompress(block) if decoder else block;out.write(data);crc=zlib.crc32(data,crc);size+=len(data)
            if decoder:
                data=decoder.flush();out.write(data);crc=zlib.crc32(data,crc);size+=len(data)
        if size!=entry.file_size or crc!=entry.CRC:raise ValueError('Extracted national layer failed ZIP CRC/size validation')
        partial.replace(target);compressed.unlink();checkpoint.unlink()
    digest.update(entry.filename.encode())
    with target.open('rb') as source:
        for block in iter(lambda:source.read(4*1024*1024),b''):digest.update(block)
    entries.append({'name':entry.filename,'bytes':entry.file_size,'crc32':entry.CRC})
    print('Verified',target.name,flush=True)
(CACHE/'mx-topo-provenance.json').write_text(json.dumps({'url':url,'archiveBytes':meta['bytes'],'selectedFiles':entries,'selectedContentSHA256':digest.hexdigest()},indent=2))
print('Selected national topographic layers complete',flush=True)
