"""Join validated national extents to the unchanged North America directory.

Export is explicit; it never changes the running Harper database. Final batch
coverage and failures accompany the results so missing data is not hidden.
"""
import importlib.util,gzip,hashlib,json,sqlite3,sys,zlib
from pathlib import Path
from collections import defaultdict,Counter
from shapely import wkb
from shapely.geometry import Point,box
from shapely.strtree import STRtree
import math
s=importlib.util.spec_from_file_location('extents',Path(__file__).with_name('day10-national-extents.py'));m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
ROOT=m.ROOT;OUT=m.OUT;CACHE=m.CACHE

def name_keys(value,country):
    key=m.key(value);keys={key}
    if country=='MX':
        for prefix in ('rio ','arroyo '):
            if key.startswith(prefix):keys.add(key[len(prefix):])
    return keys

def export():
    border_spec=importlib.util.spec_from_file_location('borders',Path(__file__).with_name('day10-national-borders.py'))
    borders=importlib.util.module_from_spec(border_spec);border_spec.loader.exec_module(borders)
    near_border,border_source=borders.load(CACHE)
    rivers=[json.loads(x) for x in gzip.open(OUT/'rivers.jsonl.gz','rt')]
    endpoints={x['id']:x for x in map(json.loads,gzip.open(OUT/'endpoints.jsonl.gz','rt'))}
    baseline=CACHE/'continental-geometry.jsonl.gz'
    if not baseline.exists():baseline.write_bytes((OUT/'geometry.jsonl.gz').read_bytes())
    previous={x['id']:x for x in map(json.loads,gzip.open(baseline,'rt'))}
    indices={};identities={};stats={};spatial={}
    for country in ('US','CA','MX'):
        db=sqlite3.connect(CACHE/f'{country}.sqlite');db.row_factory=sqlite3.Row
        inventory=json.loads((CACHE/({'US':'us','CA':'ca','MX':'mx'}[country]+'-inventory.json')).read_text())
        expected=len([i for i in inventory if (i['key'].endswith('.zip') if country=='US' else i['url'].endswith('_shp_en.zip') if country=='CA' else True)])
        batches=db.execute('SELECT count(*),coalesce(sum(records),0),coalesce(sum(named),0) FROM batches').fetchone()
        stats[country]={'completed':batches[0],'expected':expected,'networkFeatures':batches[1],'namedFeatures':batches[2],'sourceName':m.SOURCES[country][0],'sourceUrl':m.SOURCES[country][1]}
        names=defaultdict(set);records={}
        if (CACHE/f'{country}-extents.sqlite').exists():
            extents=sqlite3.connect(CACHE/f'{country}-extents.sqlite');extents.row_factory=sqlite3.Row
            for row in extents.execute('SELECT * FROM extents'):
                r=dict(row);records[r['identity']]=r
                for name in [r['name']]+json.loads(r['aliases']):
                    for key in name_keys(name,country):names[key].add(r['identity'])
        indices[country]=names;identities[country]=records
        ids=[i for i,r in records.items() if r['geometry']]
        geoms=[wkb.loads(zlib.decompress(records[i]['geometry'])) for i in ids]
        spatial[country]=(STRtree(geoms),ids,geoms)
        print('Indexed national geometry',country,len(ids),flush=True)
    if any(s['completed']<s['expected'] for s in stats.values()) and '--allow-incomplete' not in sys.argv:
        raise SystemExit('National ingestion incomplete; refusing an unlabeled final export: '+json.dumps(stats))
    us_mouth_data=json.loads((CACHE/'US-mouths.json').read_text())
    us_mouths=us_mouth_data['records']
    mouth_data=json.loads((CACHE/'CA-mouths.json').read_text())
    mouths_by_name=defaultdict(list);mouths_by_identity=defaultdict(list)
    for mouth in mouth_data['records']:
        mouths_by_name[m.key(mouth['name'])].append(mouth)
        mouths_by_identity[mouth['identity']].append(mouth)
    coverage=defaultdict(Counter);reasons=Counter();provenance=Counter();output=[];crosswalk=Counter()
    for river in rivers:
        rid=river['id'];country=river['countryCode'];record=None;method=None
        ep=endpoints.get(rid,{})
        official_mouth=None
        if country=='CA':
            nearby={}
            for name in [river['name']]+river['aliases']:
                for mouth in mouths_by_name.get(m.key(name),[]):
                    if m.distance((river['lon'],river['lat']),(mouth['lon'],mouth['lat']))<=100:
                        nearby[mouth['identity']]=mouth
            if len(nearby)==1:
                official_mouth=next(iter(nearby.values()))
                record=identities['CA'].get(official_mouth['identity'])
                if record:method='Official Canadian name and mouth match within 100 m; shared CGNDB feature identity in NHN'
            if record is None and ep.get('authority')=='Wikidata' and 'mouthLat' in ep and 'sourceLat' in ep:
                anchored={}
                for name in [river['name']]+river['aliases']:
                    for mouth in mouths_by_name.get(m.key(name),[]):
                        if m.distance((ep['mouthLon'],ep['mouthLat']),(mouth['lon'],mouth['lat']))<=1000:
                            anchored[mouth['identity']]=mouth
                if len(anchored)==1:
                    official_mouth=next(iter(anchored.values()));record=identities['CA'].get(official_mouth['identity'])
                    if record:method='Explicit GeoNames-linked reported mouth agrees with a unique same-name CGNDB mouth within 1 km; shared NHN feature identity'
        if record is None and country=='US' and ep.get('authority')=='USGS GNIS':
            record=identities[country].get(ep['authorityId'].lstrip('0'))
            if record:method='Official GNIS identifier shared by directory enrichment and NHDPlus HR'
        if record is None:
            ids=set()
            for name in [river['name']]+river['aliases']:
                for key in name_keys(name,country):ids.update(indices[country].get(key,()))
            point=Point(river['lon'],river['lat']);near=[]
            tree,geometry_ids,geometries=spatial[country]
            dy=250/111195;dx=dy/max(0.01,math.cos(math.radians(point.y)))
            close=tree.query(box(point.x-dx,point.y-dy,point.x+dx,point.y+dy)) if ids else []
            for index in close:
                identity=geometry_ids[index]
                if identity not in ids:continue
                r=identities[country][identity]
                geom=geometries[index]
                from shapely.ops import nearest_points
                q=nearest_points(point,geom)[1]
                if m.distance((point.x,point.y),(q.x,q.y))<=250:near.append(r)
            if len(near)==1:record=near[0];method='Unique normalized name or alias within 250 m of the national named network'
            elif len(near)>1:crosswalk['ambiguous']+=1
        result=dict(previous[rid])
        if record:
            crosswalk['nationalMatch']+=1
            result={'id':rid,'status':record['status'],'reason':record['reason'],'geometryId':country+':'+record['identity'],'geometryName':record['name'],'sourceName':m.SOURCES[country][0],'sourceUrl':m.SOURCES[country][1],
                    'method':method+'. Directed primary named channel; stops before another named river. '+str(record.get('inferredDirections',0))+' segment directions inferred from agreeing directed neighbours at both ends. WGS84; mapped extent, not surveyed headwaters.'}
            if country=='MX':
                result['method']=method+'. Direction supported by at least two agreeing detailed-network flow vectors. Mouth supported by a mapped receiving watercourse, shoreline, or coastline. Upstream point approximate; coordinates WGS84.'
            if len(river.get('countryCodes',[country]))>1:
                result.update(status='unresolved',reason='national_cross_border_extent')
            if result['status']=='derived':
                result.update(upstreamLat=record['upLat'],upstreamLon=record['upLon'],downstreamLat=record['downLat'],downstreamLon=record['downLon'])
        elif country=='MX' and result['status']!='derived':
            result={'id':rid,'status':'unresolved','reason':'national_named_network_unmatched','sourceName':m.SOURCES['MX'][0],'sourceUrl':m.SOURCES['MX'][1]}
        elif result['status']=='derived':result['sourceName']='GSriver continental network'
        if country=='CA' and record and result['status']=='unresolved' and result['reason']!='national_cross_border_extent' and ep.get('authority')=='Wikidata' and 'sourceLat' in ep and 'mouthLat' in ep and record['geometry']:
            # A complete network trace is unnecessary when both ends have
            # independent attributed anchors. Snap only the approximate upper
            # point onto the same official named geometry; retain the official
            # mouth itself. This does not assert continuity across network gaps.
            anchors=[p for p in mouths_by_identity.get(record['identity'],[]) if m.distance((ep['mouthLon'],ep['mouthLat']),(p['lon'],p['lat']))<=1000]
            locations={(round(p['lon'],6),round(p['lat'],6)) for p in anchors}
            if len(locations)==1:
                from shapely.ops import nearest_points
                geom=wkb.loads(zlib.decompress(record['geometry']));q=nearest_points(Point(ep['sourceLon'],ep['sourceLat']),geom)[1]
                tolerance=min(160934,max(250,geom.length*111195*.2))
                if m.distance((ep['sourceLon'],ep['sourceLat']),(q.x,q.y))<=tolerance and m.distance((q.x,q.y),(anchors[0]['lon'],anchors[0]['lat']))>2:
                    official_mouth=anchors[0]
                    result.update(status='derived',reason='national_anchored_points',upstreamLat=q.y,upstreamLon=q.x,downstreamLat=official_mouth['lat'],downstreamLon=official_mouth['lon'])
                    result['method']=method+'. Approximate upstream point on the same NHN named geometry near an explicitly reported source; official CGNDB mouth independently agrees with the reported mouth within 1 km. A continuous whole-river trace is not asserted.'
        if result['status']=='derived':
            evidence=record.get('mouthEvidence') if record else None
            mouth_url=result.get('sourceUrl')
            if evidence=='USGS directed network terminus':evidence=None
            same_named_receiver=record and record.get('mouthEvidence') and record['mouthEvidence'].startswith('Direct mapped confluence with ') and m.key(record['mouthEvidence'].removeprefix('Direct mapped confluence with '))==m.key(record['name'])
            if country=='US' and record and not same_named_receiver:
                anchor=us_mouths.get(record['identity'])
                if anchor and m.distance((result['downstreamLon'],result['downstreamLat']),(anchor['lon'],anchor['lat']))<=10000:
                    # The official coordinate is the mouth. A generalized graph
                    # end can sit within a broad estuary or confluence; do not
                    # publish that displaced point in place of the GNIS mouth.
                    result.update(downstreamLat=anchor['lat'],downstreamLon=anchor['lon'])
                    evidence='Official GNIS mouth coordinate for the same named feature'
                    mouth_url=anchor['sourceUrl']
            if country=='CA':
                candidates=mouths_by_identity.get(record['identity'],[]) if record else ([official_mouth] if official_mouth else [])
                candidates=[p for p in candidates if m.distance((result['downstreamLon'],result['downstreamLat']),(p['lon'],p['lat']))<=(10000 if record else 100)]
                official_mouth=min(candidates,key=lambda p:m.distance((result['downstreamLon'],result['downstreamLat']),(p['lon'],p['lat']))) if candidates else None
                if official_mouth:
                    result.update(downstreamLat=official_mouth['lat'],downstreamLon=official_mouth['lon'])
                    evidence='Official CGNDB river mouth: '+official_mouth['id']
                    mouth_url=official_mouth['sourceUrl']
            if not evidence and 'mouthLat' in ep and m.distance((result['downstreamLon'],result['downstreamLat']),(ep['mouthLon'],ep['mouthLat']))<=100:
                evidence=ep['authority']+' mouth agrees with the mapped outlet within 100 m'
                mouth_url=ep['sourceUrl']
            if same_named_receiver:evidence=None
            if evidence:
                result['mouthEvidence']=evidence;result['mouthSourceUrl']=mouth_url
            else:
                result.update(status='unresolved',reason='national_mouth_unverified')
                for field in ('upstreamLat','upstreamLon','downstreamLat','downstreamLon'):result.pop(field,None)
        if result['status']=='derived' and m.distance((result['upstreamLon'],result['upstreamLat']),(result['downstreamLon'],result['downstreamLat']))<=2:
            result.update(status='unresolved',reason='coincident_geometry_ends')
            for field in ('upstreamLat','upstreamLon','downstreamLat','downstreamLon'):result.pop(field,None)
        if result['status']=='derived' and any(near_border(result[p+'Lon'],result[p+'Lat'],country) for p in ('upstream','downstream')):
            result.update(status='unresolved',reason='national_border_proximity')
            for field in ('upstreamLat','upstreamLon','downstreamLat','downstreamLon'):result.pop(field,None)
        if result['status']=='derived':provenance[result['sourceName']]+=1
        coverage[country][result['status']]+=1;reasons[result['reason']]+=1;output.append(result)
    raw=('\n'.join(json.dumps(r,separators=(',',':'),ensure_ascii=False) for r in output)+'\n').encode()
    (OUT/'geometry.jsonl.gz').write_bytes(gzip.compress(raw,mtime=0))
    mx_source=json.loads((CACHE/'mx-topo-provenance.json').read_text())
    mx_audit=json.loads((CACHE/'MX-extent-summary.json').read_text())
    manifest={'version':hashlib.sha256(raw).hexdigest()[:16],'datasetVersion':json.loads((OUT/'dataset.json').read_text())['version'],'records':len(output),'evaluated':len(output),'coverage':dict(coverage),'reasons':dict(reasons),'national':stats,'derivedBySource':dict(provenance),'crosswalk':dict(crosswalk),'canadianMouthSource':{k:v for k,v in mouth_data.items() if k!='records'},'usMouthSource':{k:v for k,v in us_mouth_data.items() if k!='records'},
      'mexicanNamedSource':{'sourceUrl':mx_source['url'],'selectedContentSHA256':mx_source['selectedContentSHA256'],'namedLineParts':mx_audit['namedParts'],'namedComponents':mx_audit['components']},
      'internationalBoundaryScreen':border_source,
      'source':'National NHDPlus HR / NHN / INEGI regional datasets; conservative GSriver fallback',
      'method':'Official GNIS identity or unique exact name/alias plus <=250 m to national named geometry. A directed named network supplies an approximate upstream point; independently attributed source/mouth anchors may instead support a pair without a continuous trace. Mouth requires a direct confluence, shoreline, or authoritative mouth anchor. An official GNIS mouth takes precedence over a generalized network endpoint with shared identity and <=10 km agreement. The exported point is the official mouth, not an approximate location within that tolerance. Cross-border extents, cycles, missing links and ambiguous branches withheld.',
      'limitations':'Mapped extents are not surveyed headwaters. Mexico combines named 1:250,000 topographic watercourses with detailed 1:50,000 flow direction. Names from separate toponym labels are never propagated onto unnamed channels. The coarser named layer omits many small streams. National batch completion does not guarantee every directory record has matching geometry. Cross-border rivers remain unresolved without a validated continuous named path.'}
    (OUT/'geometry-coverage.json').write_text(json.dumps(manifest,indent=2)+'\n')
    (CACHE/'national-export-report.json').write_text(json.dumps(manifest,indent=2)+'\n')
    print(json.dumps(manifest,indent=2),flush=True)
if __name__=='__main__':export()
