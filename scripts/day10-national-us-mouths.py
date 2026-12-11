"""Retain GNIS river mouths by official ID for independent national outlet checks."""
import csv,hashlib,io,json,zipfile
from pathlib import Path
from pyproj import Transformer
ROOT=Path(__file__).resolve().parent.parent;cache=ROOT/'.harper/river-national'
p=ROOT/'.harper/river-enrichment/gnis-national.zip'
transform=Transformer.from_crs('EPSG:4269','EPSG:4326',always_xy=True);rows={}
with zipfile.ZipFile(p) as z,io.TextIOWrapper(z.open('Text/DomesticNames_National.txt'),encoding='utf-8-sig') as f:
    for r in csv.DictReader(f,delimiter='|'):
        if r['feature_class']!='Stream':continue
        try:lat=float(r['prim_lat_dec']);lon=float(r['prim_long_dec'])
        except (ValueError,KeyError):continue
        if not -90<=lat<=90 or not -180<=lon<=180 or (lat==0 and lon==0):continue
        lon,lat=transform.transform(lon,lat)
        rows[r['feature_id'].lstrip('0')]={'lat':lat,'lon':lon,'name':r['feature_name'],'sourceUrl':'https://edits.nationalmap.gov/apps/gaz-domestic/public/search/names/'+r['feature_id']}
(cache/'US-mouths.json').write_text(json.dumps({'sourceDatum':'NAD83','outputDatum':'WGS84','sha256':hashlib.sha256(p.read_bytes()).hexdigest(),'records':rows}))
print('GNIS mouth anchors',len(rows))
