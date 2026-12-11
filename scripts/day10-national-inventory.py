"""Discover the current official regional downloads; no guessed product codes."""
import concurrent.futures,json,re,urllib.request,urllib.parse,xml.etree.ElementTree as ET
from pathlib import Path
from shapely.geometry import shape
CACHE=Path(__file__).resolve().parent.parent/'.harper/river-national';CACHE.mkdir(parents=True,exist_ok=True)
def save(name,data):
    path=CACHE/name;tmp=path.with_suffix('.tmp');tmp.write_text(json.dumps(data,indent=2));tmp.replace(path)
def read(url):return urllib.request.urlopen(url,timeout=120).read()
def us():
    prefix='StagedProducts/Hydrography/NHDPlusHR/VPU/Current/GDB/'
    root=ET.fromstring(read('https://prd-tnm.s3.amazonaws.com/?list-type=2&prefix='+prefix));ns={'s':'http://s3.amazonaws.com/doc/2006-03-01/'}
    if root.find('s:IsTruncated',ns).text=='true':raise ValueError('Inventory requires pagination; refuse a partial inventory')
    rows=[{'key':c.find('s:Key',ns).text,'bytes':int(c.find('s:Size',ns).text)} for c in root.findall('s:Contents',ns) if c.find('s:Key',ns).text.endswith('.zip')]
    save('us-inventory.json',rows);print('US regional archives',len(rows),flush=True)
def ca():
    base='https://ftp.maps.canada.ca/pub/nrcan_rncan/vector/geobase_nhn_rhn/shp_en/'
    def region(n):
        url=base+f'{n:02d}/';html=read(url).decode()
        return [{'url':url+x,'country':'CA'} for x in re.findall(r'href="(nhn_[^"/]+_shp_en\.zip)"',html)]
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:rows=sum(pool.map(region,range(1,12)),[])
    save('ca-inventory.json',rows);print('CA work units',len(rows),flush=True)
def mx():
    url='https://antares.inegi.org.mx/geoserver/AnalisisEspacial/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=AnalisisEspacial:Regiones&outputFormat=application/json'
    regions=json.loads(read(url));save('mx-regions.json',regions)
    def region(f):
        point=shape(f['geometry']).representative_point()
        request=urllib.request.Request('https://antares.inegi.org.mx/siatl_servicios/webresources/descargarHidro',data=urllib.parse.urlencode({'x':point.x,'y':point.y}).encode())
        data=json.loads(read(request))
        if not data.get('data',{}).get('url_region'):raise ValueError('Missing official regional download: '+f['properties']['CVE_RH'])
        return {'region':f['properties']['CVE_RH'],'data':data}
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:rows=list(pool.map(region,regions['features']))
    if len(rows)!=37:raise ValueError('Unexpected Mexican region inventory; inspect before processing')
    save('mx-inventory.json',rows);print('MX hydrologic regions',len(rows),flush=True)
if __name__=='__main__':
    for task in (us,ca,mx):task()
