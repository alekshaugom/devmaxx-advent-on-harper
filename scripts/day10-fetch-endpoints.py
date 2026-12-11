"""Cache bulk GNIS and explicit Wikidata endpoints; respect WDQS's outage rate limit.
Run before day10-enrich.py. Failed queries abort rather than publish a partial snapshot.
"""
import json,pathlib,time,urllib.request,urllib.parse
ROOT=pathlib.Path(__file__).resolve().parent.parent
CACHE=ROOT/'.harper/river-enrichment';CACHE.mkdir(parents=True,exist_ok=True)
GNIS='https://prd-tnm.s3.amazonaws.com/StagedProducts/GeographicNames/DomesticNames/DomesticNames_National_Text.zip'
if not (CACHE/'gnis-national.zip').exists():
 with urllib.request.urlopen(GNIS,timeout=90) as r:(CACHE/'gnis-national.zip').write_bytes(r.read())
queries={
 'source':'?river p:P885 ?statement. ?statement pq:P625 ?coord.',
 'mouth':'?river p:P403 ?statement. ?statement pq:P625 ?coord; ps:P403 ?destination.',
 'source-qualified':'?river p:P625 ?statement. ?statement ps:P625 ?coord; pq:P518 wd:Q7376362.',
 'mouth-qualified':'?river p:P625 ?statement. ?statement ps:P625 ?coord; pq:P518 wd:Q1233637.'}
combined=[]
for name,pattern in queries.items():
 file=CACHE/('wdqs-'+name+'.json')
 q='SELECT ?river ?geonames ?coord ?destination WHERE { '+pattern+' ?river wdt:P1566 ?geonames. FILTER NOT EXISTS { ?statement wikibase:rank wikibase:DeprecatedRank } }'
 (CACHE/('wdqs-'+name+'.rq')).write_text(q)
 if not file.exists():
  # Space all requests, including the first (other runs may have just queried).
  print('Waiting for respectful request interval: '+name,flush=True);time.sleep(65)
  url='https://query.wikidata.org/sparql?'+urllib.parse.urlencode({'query':q,'format':'json'})
  with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'RiverAtlasLocalResearch/1.0','Accept':'application/sparql-results+json'}),timeout=90) as r:data=r.read()
  json.loads(data)['results']['bindings'];file.write_bytes(data)
 rows=json.loads(file.read_text())['results']['bindings']
 for row in rows:row['kind']={'type':'literal','value':name.split('-')[0]}
 combined.extend(rows);print(name,len(rows),flush=True)
(CACHE/'wikidata-endpoints.json').write_text(json.dumps({'results':{'bindings':combined}}))
print('Completed bulk endpoint snapshot:',len(combined),flush=True)
