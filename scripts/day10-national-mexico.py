"""Combine INEGI named 1:250,000 watercourses with directed 1:50,000 flowlines.

Names come from actual line attributes, never a nearest toponym label. Direction
requires agreeing local flow vectors at two or more places on the named line.
Mouths require an explicit coast, lake shoreline, or different named river.
"""
import importlib.util,json,sqlite3,zlib,math,sys,itertools
from pathlib import Path
from collections import defaultdict,Counter
import fiona
from shapely import wkb
from shapely.geometry import shape,Point,box,GeometryCollection
from shapely.ops import transform,nearest_points
from shapely.strtree import STRtree
from pyproj import Transformer
s=importlib.util.spec_from_file_location('extent',Path(__file__).with_name('day10-national-extents.py'));m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
CACHE=m.CACHE
SOURCE='https://www.inegi.org.mx/app/biblioteca/ficha.html?upc=794551091968'

def index_network():
    source=sqlite3.connect(CACHE/'MX.sqlite',timeout=120)
    out=sqlite3.connect(CACHE/'MX-spatial.sqlite',timeout=120)
    out.executescript('PRAGMA journal_mode=WAL; CREATE VIRTUAL TABLE IF NOT EXISTS idx USING rtree(id,minx,maxx,miny,maxy); CREATE TABLE IF NOT EXISTS progress (id INTEGER PRIMARY KEY,lastrow INTEGER);')
    row=out.execute('SELECT lastrow FROM progress WHERE id=1').fetchone();last=row[0] if row else 0
    maximum=source.execute('SELECT max(rowid) FROM mx_network').fetchone()[0] or 0
    pending=[];count=0
    for rid,blob in source.execute('SELECT rowid,geometry FROM mx_network WHERE rowid>? AND rowid<=? AND direction=1 AND enabled=1',(last,maximum)):
        g=wkb.loads(zlib.decompress(blob));a,b,c,d=g.bounds;pending.append((rid,a,c,b,d));count+=1
        if len(pending)>=5000:
            with out:out.executemany('INSERT OR REPLACE INTO idx VALUES (?,?,?,?,?)',pending)
            pending=[]
    with out:
        out.executemany('INSERT OR REPLACE INTO idx VALUES (?,?,?,?,?)',pending)
        out.execute('INSERT OR REPLACE INTO progress VALUES (1,?)',(maximum,))
    print('Indexed directed Mexican flowlines',count,'through row',maximum,flush=True)

def normalized(s):
    k=m.key(s)
    for prefix in ('rio ','arroyo '):
        if k.startswith(prefix):return k[len(prefix):]
    return k

def build():
    folder=CACHE/'mx-topo/conjuntonacional_shp/conjunto_de_datos'
    db=sqlite3.connect(CACHE/'MX.sqlite');db.execute('ATTACH DATABASE ? AS spatial',(str(CACHE/'MX-spatial.sqlite'),))
    def nearby(point,radius=80):
        dy=radius/111195;dx=dy/max(.1,math.cos(math.radians(point.y)))
        return db.execute('SELECT n.rowid,n.geometry FROM spatial.idx i JOIN mx_network n ON n.rowid=i.id WHERE i.minx<=? AND i.maxx>=? AND i.miny<=? AND i.maxy>=?',(point.x+dx,point.x-dx,point.y+dy,point.y-dy))
    def direction(line):
        votes=[]
        for fraction in (.2,.5,.8):
            point=line.interpolate(fraction,normalized=True);ranked=[]
            for rid,blob in nearby(point):
                g=wkb.loads(zlib.decompress(blob))
                if g.geom_type!='LineString':continue
                q=nearest_points(point,g)[1];distance=m.distance((point.x,point.y),(q.x,q.y))
                if distance<=80:ranked.append((distance,g))
            if not ranked:continue
            ranked.sort(key=lambda x:x[0])
            if len(ranked)>1 and ranked[1][0]-ranked[0][0]<5:continue
            reference=ranked[0][1];position=reference.project(point)
            a=reference.interpolate(max(0,position-.0001));b=reference.interpolate(min(reference.length,position+.0001))
            center=line.length*fraction;c=line.interpolate(max(0,center-.0001));d=line.interpolate(min(line.length,center+.0001))
            u=(b.x-a.x,b.y-a.y);v=(d.x-c.x,d.y-c.y);den=math.hypot(*u)*math.hypot(*v)
            if not den:continue
            cosine=(u[0]*v[0]+u[1]*v[1])/den
            if abs(cosine)>=.85:votes.append(1 if cosine>0 else -1)
        return votes[0] if len(votes)>=2 and len(set(votes))==1 else 0
    features=[];named=defaultdict(list)
    with fiona.open(folder/'corriente_ag250_l.shp',encoding='cp1252') as source:
        project=Transformer.from_crs(source.crs,'EPSG:4326',always_xy=True)
        for record in source:
            p=record['properties'];name=p.get('nombre') or ''
            if m.key(name) in ('','ninguno','indeterminado'):continue
            geom=transform(project.transform,shape(record['geometry'])).simplify(.00001,preserve_topology=True)
            parts=list(geom.geoms) if hasattr(geom,'geoms') else [geom]
            for part_index,line in enumerate(parts):
                if line.geom_type!='LineString' or line.length==0:continue
                ident=str(p['identifica'])+':'+str(part_index);i=len(features)
                features.append({'id':ident,'name':name,'line':line,'direction':None})
                named[normalized(name)].append(i)
    print('Named INEGI line parts',len(features),'names',len(named),flush=True)
    tree=STRtree([f['line'] for f in features]);water=[];water_names=[];coast=[]
    for file,target in [('cuerpo_agua250_a.shp',water),('linea_costa250_l.shp',coast)]:
        with fiona.open(folder/file,encoding='cp1252') as source:
            project=Transformer.from_crs(source.crs,'EPSG:4326',always_xy=True)
            for r in source:
                if not r['geometry']:continue
                g=transform(project.transform,shape(r['geometry']))
                if target is water:
                    water_names.append(normalized(r['properties'].get('nombre') or ''))
                    g=g.boundary
                target.append(g)
    water_tree=STRtree(water);coast_tree=STRtree(coast)
    out=sqlite3.connect(CACHE/'MX-extents.sqlite')
    out.execute('CREATE TABLE IF NOT EXISTS extents (identity TEXT PRIMARY KEY,name TEXT,aliases TEXT,status TEXT,reason TEXT,upLon REAL,upLat REAL,downLon REAL,downLat REAL,segments INTEGER,geometry BLOB,inferredDirections INTEGER,mouthEvidence TEXT)')
    def touching(point,tree,geoms,radius=50):
        for i in tree.query(point.buffer(.001)):
            q=nearest_points(point,geoms[i])[1]
            if m.distance((point.x,point.y),(q.x,q.y))<=radius:return True
        return False
    def orientation_for(i):
        if features[i]['direction'] is None:features[i]['direction']=direction(features[i]['line'])
        return features[i]['direction']
    def lake_mouth(point,component,name):
        for wi in water_tree.query(point.buffer(.001)):
            # Wide river channels are also represented as water polygons.
            # Entering a same-named polygon is not the river's mouth.
            if water_names[wi]==name:continue
            boundary=water[wi];q=nearest_points(point,boundary)[1]
            if m.distance((point.x,point.y),(q.x,q.y))>50:continue
            continuation=False
            for j in tree.query(boundary.envelope):
                if j in component or normalized(features[j]['name'])!=name:continue
                f=features[j];orientation=orientation_for(j)
                candidates=[f['line'].coords[0],f['line'].coords[-1]] if not orientation else [f['line'].coords[0] if orientation==1 else f['line'].coords[-1]]
                for xy in candidates:
                    q=nearest_points(Point(xy[:2]),boundary)[1]
                    if m.distance(xy,(q.x,q.y))<=50:continuation=True
            if not continuation:return True
        return False
    counts=Counter();rows=[];done=0
    for name,indices in named.items():
        # Disjoint rivers sharing a common name remain separate identities.
        ends_map=defaultdict(list)
        for i in indices:
            line=features[i]['line']
            for p in (line.coords[0],line.coords[-1]):ends_map[m.xy_key(p[:2])].append(i)
        remaining=set(indices)
        while remaining:
            seed=next(iter(remaining));component=set();stack=[seed]
            while stack:
                i=stack.pop()
                if i in component:continue
                component.add(i);remaining.discard(i);line=features[i]['line']
                for p in (line.coords[0],line.coords[-1]):stack.extend(j for j in ends_map[m.xy_key(p[:2])] if j not in component)
            nodes={};weights={};starts=defaultdict(list);links={};reason=None;extent=None;evidence=None
            for i in component:
                f=features[i];line=f['line'];orientation=orientation_for(i)
                if not orientation:reason='national_direction_unknown';continue
                a,b=tuple(line.coords[0][:2]),tuple(line.coords[-1][:2]);nodes[i]=(a,b) if orientation==1 else (b,a);weights[i]=line.length
                starts[m.xy_key(nodes[i][0])].append(i)
            if not reason:
                for i,(a,b) in nodes.items():
                    targets=[j for j in starts[m.xy_key(b)] if j!=i]
                    if len(targets)>1:reason='multiple_primary_heads_or_outlets';break
                    if targets:links[i]=targets[0]
            if not reason:extent,reason=m.graph_extent(nodes,links,weights)
            if extent:
                mouth=Point(extent[1])
                if touching(mouth,coast_tree,coast):evidence='INEGI named watercourse meets the mapped coastline'
                elif lake_mouth(mouth,component,name):evidence='INEGI named watercourse meets a mapped lake or reservoir shoreline'
                else:
                    receivers=[]
                    for j in tree.query(mouth.buffer(.0005)):
                        if j in component or normalized(features[j]['name'])==name:continue
                        q=nearest_points(mouth,features[j]['line'])[1]
                        if m.distance((mouth.x,mouth.y),(q.x,q.y))<=25:
                            orientation=orientation_for(j);line=features[j]['line'];position=line.project(q)
                            remaining_length=line.length-position if orientation==1 else position if orientation==-1 else 0
                            if remaining_length>.0005:receivers.append(features[j]['name'])
                    if receivers:evidence='INEGI mapped confluence with '+', '.join(sorted(set(receivers)))
                if not evidence:reason='national_mouth_unverified';extent=None
            ident='INEGI250:'+min(features[i]['id'] for i in component)
            aliases=sorted({features[i]['name'] for i in component});geom=GeometryCollection([features[i]['line'] for i in component]);coords=(*extent[0],*extent[1]) if extent else (None,)*4
            rows.append((ident,aliases[0],json.dumps(aliases[1:]),'derived' if extent else 'unresolved',reason,*coords,len(component),zlib.compress(geom.wkb),len(component),evidence));counts[reason]+=1;done+=1
            if len(rows)>=250:
                with out:out.executemany('INSERT OR REPLACE INTO extents VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',rows)
                rows=[];print('Mexican named components',done,dict(counts),flush=True)
    with out:out.executemany('INSERT OR REPLACE INTO extents VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',rows)
    (CACHE/'MX-extent-summary.json').write_text(json.dumps({'sourceUrl':SOURCE,'namedParts':len(features),'components':done,'reasons':dict(counts)},indent=2))
    print('Mexico named network audit complete',dict(counts),flush=True)
if __name__=='__main__':
    index_network()
    if '--index-only' not in sys.argv:build()
