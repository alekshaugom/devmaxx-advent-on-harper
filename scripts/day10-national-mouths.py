"""Authoritative Canadian river mouth anchors, separate from approximate starts.

NRCan documents that flowing-water feature coordinates are at the mouth:
https://prod-natural-resources.azure.cloud.nrcan-rncan.gc.ca/maps-tools-publications/maps/geographical-names-board-canada/about-canadian-geographical-names-database
The national CSV shares the NAD83(CSRS98) reference of the companion shapefile.
"""
import csv,io,json,zipfile,urllib.request,hashlib
from pathlib import Path
from pyproj import Transformer
CACHE=Path(__file__).resolve().parent.parent/'.harper/river-national'
URL='https://ftp.maps.canada.ca/pub/nrcan_rncan/vector/geobase_cgn_toponyme/prov_csv_eng/cgn_canada_csv_eng.zip'
p=CACHE/'cgn_canada_csv_eng.zip'
if not p.exists():urllib.request.urlretrieve(URL,p)
transform=Transformer.from_crs('EPSG:4617','EPSG:4326',always_xy=True)
rows=[]
with zipfile.ZipFile(p) as z:
    name=next(n for n in z.namelist() if n.endswith('.csv'))
    for row in csv.DictReader(io.TextIOWrapper(z.open(name),encoding='utf-8-sig')):
        if row['Concise Code']!='RIV':continue
        lon,lat=transform.transform(float(row['Longitude']),float(row['Latitude']))
        rows.append({'id':row['CGNDB ID'],'identity':row['Toponymic Feature ID'],'name':row['Geographical Name'],'lat':lat,'lon':lon,'sourceUrl':URL})
(CACHE/'CA-mouths.json').write_text(json.dumps({'sourceUrl':URL,'sha256':hashlib.sha256(p.read_bytes()).hexdigest(),'sourceDatum':'NAD83(CSRS98)','outputDatum':'WGS84','records':rows},ensure_ascii=False))
print('Official Canadian river mouth records',len(rows))
