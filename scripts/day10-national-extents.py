"""Derive only unambiguous directed named-network extents from national caches.

A disconnected graph, unknown direction, cycle, multiple primary heads/outlets,
or missing downstream national linkage is explicitly unresolved. No endpoints
are inferred from a directory point, town, bounding box, or longest basin path.
"""
import gzip,hashlib,importlib.util,itertools,json,math,sqlite3,sys,unicodedata,re,zlib
from collections import Counter,defaultdict
from functools import lru_cache
from pathlib import Path
from shapely import wkb
from shapely.geometry import Point
from shapely.strtree import STRtree
ROOT=Path(__file__).resolve().parent.parent
CACHE=ROOT/'.harper/river-national'
OUT=ROOT/'examples/day-10-river-atlas/lib'
SOURCES={'US':('USGS NHDPlus HR','https://www.usgs.gov/national-hydrography/nhdplus-high-resolution'),
         'CA':('Natural Resources Canada NHN','https://open.canada.ca/data/en/dataset/a4b190fe-e090-4e6d-881e-b87956c07977'),
         'MX':('INEGI named watercourses and flow network','https://www.inegi.org.mx/app/biblioteca/ficha.html?upc=794551091968')}
def key(s):
    s=''.join(c for c in unicodedata.normalize('NFKD',s or '').casefold() if not unicodedata.combining(c))
    return ' '.join(re.findall(r'[a-z0-9]+',s))
def ends(geometry):
    parts=list(geometry.geoms) if hasattr(geometry,'geoms') else [geometry]
    if not parts:return None
    # Multipart records must themselves be continuous and digitized consistently.
    for a,b in zip(parts,parts[1:]):
        if distance(a.coords[-1],b.coords[0])>2:return None
    return tuple(parts[0].coords[0][:2]),tuple(parts[-1].coords[-1][:2])
def distance(a,b):
    return math.hypot((a[0]-b[0])*math.cos(math.radians((a[1]+b[1])/2)),a[1]-b[1])*111195

def graph_extent(nodes,links,weights=None):
    """One outlet is required. Choose the longest upstream branch, not a surveyed spring."""
    targets=set(links.values());starts=set(nodes)-targets;outlets=set(nodes)-set(links)
    if not targets.issubset(nodes) or not starts or len(outlets)!=1:return None,'multiple_primary_heads_or_outlets'
    end=next(iter(outlets));cost={};weights=weights or {k:distance(*v) for k,v in nodes.items()}
    for start in nodes:
        path=[];seen=set();p=start
        while p not in cost:
            if p in seen:return None,'disconnected_or_cyclic_network'
            seen.add(p);path.append(p)
            if p not in links:
                if p!=end:return None,'disconnected_or_cyclic_network'
                break
            p=links[p]
        score=cost.get(p,0)
        for k in reversed(path):score+=weights.get(k,0);cost[k]=score
    start=max(starts,key=lambda k:cost[k]);up=nodes[start][0];down=nodes[end][1]
    if distance(up,down)<2:return None,'coincident_geometry_ends'
    return (up,down),'national_named_extent'

def xy_key(xy):return tuple(round(v,6) for v in xy)

def orient_unknown(nodes,unknown):
    """An unknown segment needs independently directed neighbours at BOTH ends."""
    starts=Counter(xy_key(v[0]) for k,v in nodes.items() if k not in unknown)
    ends_=Counter(xy_key(v[1]) for k,v in nodes.items() if k not in unknown)
    inferred=0
    for k in unknown:
        a,b=nodes[k];a=xy_key(a);b=xy_key(b)
        forward=ends_[a]==1 and starts[b]==1
        reverse=ends_[b]==1 and starts[a]==1
        if forward==reverse:return False,inferred
        if reverse:nodes[k]=nodes[k][::-1]
        inferred+=1
    return True,inferred

def derive(country):
    db=sqlite3.connect(CACHE/f'{country}.sqlite',timeout=120)
    out=sqlite3.connect(CACHE/f'{country}-extents.sqlite')
    out.execute('CREATE TABLE IF NOT EXISTS extents (identity TEXT PRIMARY KEY,name TEXT,aliases TEXT,status TEXT,reason TEXT,upLon REAL,upLat REAL,downLon REAL,downLat REAL,segments INTEGER,geometry BLOB)')
    if 'inferredDirections' not in {r[1] for r in out.execute('PRAGMA table_info(extents)')}:
        out.execute('ALTER TABLE extents ADD COLUMN inferredDirections INTEGER DEFAULT 0')
        out.commit()
    if 'mouthEvidence' not in {r[1] for r in out.execute('PRAGMA table_info(extents)')}:
        out.execute('ALTER TABLE extents ADD COLUMN mouthEvidence TEXT')
        out.commit()
    if country=='US':
        db.execute('CREATE INDEX IF NOT EXISTS flow_edge ON flow(edge)');db.commit()
        query='SELECT e.*,f.seq,f.next FROM edges e LEFT JOIN flow f ON f.edge=e.id ORDER BY e.identity'
    else:query='SELECT *,NULL,NULL FROM edges ORDER BY identity'
    @lru_cache(maxsize=300000)
    def downstream(seq):
        row=db.execute('SELECT f.next,e.identity FROM flow f LEFT JOIN edges e ON e.id=f.edge WHERE f.seq=?',(seq,)).fetchone()
        return row
    results=[];counts=Counter()
    for identity, group in itertools.groupby(db.execute(query),lambda r:r[2]):
        rows=list(group); name=rows[0][3];aliases=set();reason=None;nodes={};lines=[];links={};weights={}
        primary=[r for r in rows if r[8]!=2]
        if not primary:reason='no_primary_named_channel'
        unknown=set();inferred=0
        for r in primary:
            aliases.update(json.loads(r[4]));g=wkb.loads(zlib.decompress(r[10]));ends_=ends(g)
            if ends_ is None:reason='disconnected_or_cyclic_network';continue
            if country=='CA' and r[7]==2:ends_=ends_[::-1]
            elif r[7]!=1:unknown.add(r[0])
            nodes[r[0]]=ends_;lines.append(g);weights[r[0]]=r[9]
        if not reason and unknown:
            valid,inferred=orient_unknown(nodes,unknown)
            if not valid:reason='national_direction_unknown'
        if not reason:
            by_node=defaultdict(list);by_xy=defaultdict(list)
            for r in primary:
                if r[5]:by_node[r[5]].append(r[0])
                by_xy[xy_key(nodes[r[0]][0])].append(r[0])
            # Prefer actual same-name geometric continuity. A VAA primary path
            # may divert into an irrigation canal while the named river continues.
            for r in primary:
                targets=by_xy.get(xy_key(nodes[r[0]][1]),[])
                if not targets and country=='CA' and r[7]==1:
                    targets=[j for j in by_node.get(r[6],[]) if distance(nodes[r[0]][1],nodes[j][0])<=25]
                targets=[t for t in targets if t!=r[0]]
                if len(targets)>1:reason='multiple_primary_heads_or_outlets';break
                if targets:links[r[0]]=targets[0]
        if not reason and country=='US':
            seqs={r[11]:r[0] for r in primary if r[11] is not None}
            for r in primary:
                if r[0] in links:continue
                seq,dn=r[11],r[12];seen=set()
                while dn and dn not in seqs:
                    if dn in seen:reason='disconnected_or_cyclic_network';break
                    seen.add(dn);other=downstream(dn)
                    if other is None:reason='national_boundary_gap';break
                    next_,other_identity=other
                    if other_identity and other_identity!=identity:break
                    dn=next_
                if dn in seqs:links[r[0]]=seqs[dn]
        extent=None
        if not reason:extent,reason=graph_extent(nodes,links,weights)
        mouth_evidence=None
        if extent and country=='US':
            outlet=next(iter(set(nodes)-set(links)))
            terminal=next(r for r in primary if r[0]==outlet)
            if terminal[11] is not None and terminal[12]==0:
                mouth_evidence='USGS directed network terminus'
            elif terminal[12]:
                receiver=db.execute('SELECT e.identity,e.name,e.geometry FROM flow f JOIN edges e ON e.id=f.edge WHERE f.seq=?',(terminal[12],)).fetchone()
                if receiver and receiver[0]!=identity:
                    other_ends=ends(wkb.loads(zlib.decompress(receiver[2])))
                    if other_ends and distance(extent[1],other_ends[0])<=25:
                        mouth_evidence='Direct mapped confluence with '+receiver[1]
        coords=(*extent[0],*extent[1]) if extent else (None,)*4
        # Retain the mapped line for precise directory crosswalk; not a nearest-name guess.
        from shapely.geometry import MultiLineString
        from shapely.ops import linemerge
        from shapely import force_2d
        # Compact matching geometry, preserving original endpoint coordinates.
        parts=[part for line in lines for part in (list(line.geoms) if line.geom_type=='MultiLineString' else [line])]
        geom=zlib.compress(force_2d(linemerge(MultiLineString(parts))).simplify(.00005,preserve_topology=True).wkb) if parts else None
        results.append((identity,name,json.dumps(sorted(aliases)), 'derived' if extent else 'unresolved',reason,*coords,len(primary),geom,inferred,mouth_evidence));counts[reason]+=1
        if len(results)>=1000:
            with out:out.executemany('INSERT OR REPLACE INTO extents VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',results)
            results=[]
    with out:out.executemany('INSERT OR REPLACE INTO extents VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',results)
    print(country,json.dumps(counts),flush=True)
    (CACHE/f'{country}-extent-summary.json').write_text(json.dumps(counts,indent=2))

if __name__=='__main__':
    for country in sys.argv[1:] or ['US','CA']:derive(country)
