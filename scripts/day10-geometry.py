"""Audit every directory record against the complete GSriver North America geometry.

Run with .harper/river-venv/bin/python (pyshp, shapely). Raw data stays outside
the packaged app. Conservative matching deliberately leaves ambiguous rivers unresolved.
"""
import gzip, hashlib, json, math, re, unicodedata
from collections import Counter, defaultdict
from pathlib import Path
import shapefile
from shapely.geometry import LineString, Point
from shapely.strtree import STRtree

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'examples/day-10-river-atlas/lib'
CACHE = ROOT / '.harper/river-enrichment'
SOURCE = 'https://doi.org/10.6084/m9.figshare.30119851.v3'

def name_key(value):
    value = ''.join(c for c in unicodedata.normalize('NFKD', value).lower() if not unicodedata.combining(c))
    return ' '.join(re.findall(r'[a-z0-9]+', value))

def metres(a, b):
    lat = math.radians((a[1] + b[1]) / 2)
    return math.hypot((a[0]-b[0])*math.cos(lat), a[1]-b[1])*111195

def audit():
    digest=hashlib.md5()
    with (CACHE/'GSriver-NA-shp.zip').open('rb') as archive:
        for chunk in iter(lambda: archive.read(1024*1024), b''): digest.update(chunk)
    if digest.hexdigest() != 'a281b12e958270135ce8c8f98954acce':
        raise ValueError('Geometry archive differs from the audited source version')
    # Read every continental feature, including unnamed receiving watercourses.
    features=[]; names=defaultdict(list); reasons=Counter()
    reader=shapefile.Reader(str(CACHE/'gsriver/GSriver-NA-shp/GSriver-NA-shp.shp'))
    for sr in reader.iterShapeRecords():
        d=sr.record.as_dict(); points=sr.shape.points
        if len(points)<2: continue
        line=LineString(points).simplify(0.00003, preserve_topology=True)
        i=len(features)
        names[name_key(d['Rname'])].append(i)
        features.append(dict(line=line, id=d['RiverID'], name=d['Rname'], names=d['NameList'],
                             level=d['Rclass'], basin=d['MAINRIVID'], next=d['Nextdown'],
                             multipart=len(sr.shape.parts)>1, first=points[0], last=points[-1]))
    print('Loaded continental geometry:',len(features),flush=True)
    tree=STRtree([f['line'] for f in features])
    published={r['id']:r for r in map(json.loads,gzip.open(OUT/'endpoints.jsonl.gz','rt'))}
    coverage=defaultdict(Counter); rows=[]
    for count,r in enumerate(map(json.loads,gzip.open(OUT/'rivers.jsonl.gz','rt')),1):
        if count % 50000 == 0: print('Evaluated', count, flush=True)
        result={'id':r['id'],'status':'unresolved'}
        keys={name_key(n) for n in [r['name']]+r['aliases']} - {''}
        candidates=set(i for k in keys for i in names.get(k,[]))
        p=Point(r['lon'],r['lat']); close=[]
        for i in candidates:
            f=features[i]; q=f['line'].interpolate(f['line'].project(p))
            if metres((p.x,p.y),(q.x,q.y))<=250: close.append(i)
        reason='no_named_geometry_match'
        if len(close)>1: reason='multiple_geometry_matches'
        elif len(close)==1:
            i=close[0];f=features[i]
            result.update(geometryId=str(f['id']),geometryName=f['name'])
            # NameList may join Bow + Saskatchewan + Nelson, for example. Never
            # substitute the endpoints of such a drainage path for a named river.
            listed={name_key(re.sub(r':\d+$','',n)) for n in f['names'].split(';') if n}
            if f['multipart']: reason='disconnected_geometry'
            elif '*' in f['names'] or not listed or not listed.issubset(keys): reason='geometry_spans_other_names'
            else:
                # The distributed Nextdown column is not trusted: inspect spatial
                # connections to a lower-level receiving river in the same basin.
                ends=[f['first'],f['last']]; connected=[]
                for end in ends:
                    pt=Point(end); hits=[]
                    for j in tree.query(pt.buffer(0.003)):
                        other=features[int(j)]
                        if j==i or other['basin']!=f['basin'] or other['level']>=f['level']: continue
                        q=other['line'].interpolate(other['line'].project(pt))
                        if metres(end,(q.x,q.y))<=50: hits.append(int(j))
                    connected.append(hits)
                mouth=0 if connected[0] and not connected[1] else 1 if connected[1] and not connected[0] else None
                ep=published.get(r['id'],{})
                # Explicit endpoint anchors may establish direction or contradict
                # a modeled extent. A mismatch keeps the river unresolved.
                anchor_votes=[]; conflict=False
                for kind in ['source','mouth']:
                    if kind+'Lat' not in ep: continue
                    anchor=(ep[kind+'Lon'],ep[kind+'Lat'])
                    distances=[metres(anchor,end) for end in ends]
                    if min(distances)>500: conflict=True;continue
                    near=distances.index(min(distances))
                    anchor_votes.append(near if kind=='mouth' else 1-near)
                if conflict: reason='reported_extent_disagrees'
                elif len(set(anchor_votes))>1 or (mouth is not None and anchor_votes and mouth!=anchor_votes[0]): reason='flow_direction_conflict'
                else:
                    if mouth is None and anchor_votes: mouth=anchor_votes[0]
                    if mouth is None: reason='flow_direction_unresolved'
                    elif metres(*ends)<1: reason='coincident_geometry_ends'
                    else:
                        up,down=ends[1-mouth],ends[mouth]
                        result.update(status='derived',upstreamLat=up[1],upstreamLon=up[0],downstreamLat=down[1],downstreamLon=down[0],
                                      method='Named geometry within 250 m; single named path; direction from receiving-network connection or reported endpoint anchor.',
                                      sourceUrl=SOURCE)
                        reason='mapped_extent'
        result['reason']=reason;reasons[reason]+=1
        coverage[r['countryCode']][result['status']]+=1
        rows.append(result)
    raw=('\n'.join(json.dumps(r,separators=(',',':'),ensure_ascii=False) for r in rows)+'\n').encode()
    (OUT/'geometry.jsonl.gz').write_bytes(gzip.compress(raw,mtime=0))
    manifest=dict(version=hashlib.sha256(raw).hexdigest()[:16],datasetVersion=json.loads((OUT/'dataset.json').read_text())['version'],
                  records=len(rows),evaluated=len(rows),features=len(features),coverage=dict(coverage),reasons=dict(reasons),
                  source=SOURCE,sourceFileMD5='a281b12e958270135ce8c8f98954acce',
                  method='All directory records evaluated. Exact normalized name/alias plus <=250 m to mapped line; single named geometry only. Direction needs a <=50 m receiving-network connection or <=500 m explicit endpoint anchor. Conflicts, multi-name paths, missing matches and ambiguous directions remain unresolved.',
                  limitations='Mapped extents are calculated, not surveyed headwaters. Continental network omits many small streams. This is not a complete national NHD/NHN/INEGI ingestion. GSriver Nextdown values are not used. No nearest-town or centroid substitutions.')
    (OUT/'geometry-coverage.json').write_text(json.dumps(manifest,indent=2)+'\n')
    print(json.dumps(manifest,indent=2),flush=True)

if __name__=='__main__': audit()
