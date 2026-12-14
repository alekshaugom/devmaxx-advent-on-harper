from pathlib import Path
import json,subprocess,hashlib,concurrent.futures
root=Path(__file__).resolve().parents[1];base=root/'examples/day-12-premiere/lib';r=json.loads((base/'release.json').read_text());media=base/'media'
for f in r['files']:
 b=(media/f['name']).read_bytes();assert len(b)==f['bytes'];assert hashlib.sha256(b).hexdigest()==f['sha256']
def check(level):
 h=level['height'];assert level['durations']==[6]*15+[4]
 for f in sorted(media.glob(f'{h}p-*.ts')):
  p=subprocess.run(['ffprobe','-v','error','-select_streams','v:0','-read_intervals','%+#1','-show_entries','packet=flags','-of','json',str(f)],check=True,capture_output=True,text=True)
  assert 'K' in json.loads(p.stdout)['packets'][0]['flags'],str(f)
 subprocess.run(['ffmpeg','-v','error','-i',str(media/f'{h}p.m3u8'),'-f','null','-'],check=True)
 return dict(height=h,segments=16,independent=True,decoded=True,duration=94)
with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:checks=list(pool.map(check,r['levels']))
proof={'version':r['version'],'checksummedAssets':len(r['files']),'renditions':checks}
(root/'output/day12/media-verification.json').write_text(json.dumps(proof,indent=2));print(json.dumps(proof))
