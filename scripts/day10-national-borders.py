"""Conservative border screen; country boundaries never supply river coordinates."""
import hashlib,math,urllib.request,zipfile
from pathlib import Path
import fiona
from shapely.geometry import shape,Point,box
from shapely.ops import nearest_points
from shapely.strtree import STRtree

URL='https://naturalearth.s3.amazonaws.com/10m_cultural/ne_10m_admin_0_countries.zip'
def load(cache):
    archive=cache/'country-boundaries.zip'
    if not archive.exists():
        with urllib.request.urlopen(URL,timeout=120) as response:data=response.read(20*1024*1024+1)
        if len(data)>20*1024*1024:raise ValueError('Unexpected country-boundary archive size')
        archive.write_bytes(data)
    with zipfile.ZipFile(archive) as z:
        if z.testzip():raise ValueError('Country-boundary archive CRC failure')
    countries={}
    with fiona.open('zip://'+str(archive.resolve())) as source:
        for record in source:
            code=record['properties']['ADM0_A3']
            if code in ('USA','CAN','MEX','GTM','BLZ'):countries[code]=shape(record['geometry'])
    parts={'US':[],'CA':[],'MX':[]}
    for a,b,affected in [('USA','CAN',('US','CA')),('USA','MEX',('US','MX')),('MEX','GTM',('MX',)),('MEX','BLZ',('MX',))]:
        shared=countries[a].boundary.intersection(countries[b].boundary)
        lines=list(shared.geoms) if hasattr(shared,'geoms') else [shared]
        for country in affected:parts[country].extend(g for g in lines if not g.is_empty)
    trees={country:STRtree(lines) for country,lines in parts.items()}
    def near(lon,lat,country):
        point=Point(lon,lat);dy=2000/111195;dx=dy/max(.1,math.cos(math.radians(lat)))
        for index in trees[country].query(box(lon-dx,lat-dy,lon+dx,lat+dy)):
            q=nearest_points(point,parts[country][index])[1]
            if math.hypot((lon-q.x)*math.cos(math.radians(lat)),lat-q.y)*111195<=2000:return True
        return False
    return near,{'sourceUrl':URL,'sha256':hashlib.sha256(archive.read_bytes()).hexdigest(),'method':'Conservative 2 km international-boundary screen using Natural Earth 1:10m countries. Used only to withhold uncertain extents, never to derive a coordinate.'}
