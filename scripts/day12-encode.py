"""Build an immutable HLS VOD release from the approved narrated film (FFmpeg required)."""
from pathlib import Path
import subprocess,json,hashlib,concurrent.futures
root=Path(__file__).resolve().parents[1];dest=root/'examples/day-12-premiere/lib/media'
source=dest/'original.mp4'
ladder=[(240,426,400),(360,640,900),(480,854,1400),(720,1280,2900),(1080,1920,5900)]
def encode(item):
 h,w,k=item
 cmd=['ffmpeg','-y','-v','error','-i',str(source),'-map','0:v:0','-map','0:a:0','-vf',f'scale={w}:{h}','-c:v','libx264','-preset','fast','-threads','2','-b:v',f'{k}k','-minrate',f'{k}k','-maxrate',f'{k}k','-bufsize',f'{k*2}k','-x264-params','nal-hrd=cbr:force-cfr=1','-pix_fmt','yuv420p','-r','30','-g','180','-keyint_min','180','-sc_threshold','0','-c:a','aac','-b:a','96k','-ar','48000','-ac','2','-f','hls','-hls_time','6','-hls_playlist_type','vod','-hls_flags','independent_segments','-hls_segment_filename',str(dest/f'{h}p-%03d.ts'),str(dest/f'{h}p.m3u8')]
 subprocess.run(cmd,check=True);return h
with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
 for h in pool.map(encode,ladder):print(f'{h}p encoded',flush=True)
master=['#EXTM3U','#EXT-X-VERSION:3','#EXT-X-INDEPENDENT-SEGMENTS'];levels=[]
for h,w,k in ladder:
 files=sorted(dest.glob(f'{h}p-*.ts'));dur=[float(x.split(':')[1].rstrip(',')) for x in (dest/f'{h}p.m3u8').read_text().splitlines() if x.startswith('#EXTINF:')]
 peak=max(f.stat().st_size*8/d for f,d in zip(files,dur));avg=sum(f.stat().st_size for f in files)*8/sum(dur)
 master.extend([f'#EXT-X-STREAM-INF:BANDWIDTH={int(peak*1.03)},AVERAGE-BANDWIDTH={int(avg)},RESOLUTION={w}x{h},FRAME-RATE=30.000',f'{h}p.m3u8'])
 levels.append(dict(height=h,width=w,bitrate=round(avg),peakBitrate=round(peak),segments=len(files),durations=dur))
(dest/'master.m3u8').write_text('\n'.join(master)+'\n')
files=[]
for f in sorted(dest.iterdir()):
 if f.suffix not in ['.ts','.m3u8','.mp4']:continue
 data=f.read_bytes();files.append(dict(name=f.name,bytes=len(data),sha256=hashlib.sha256(data).hexdigest(),type={'.ts':'video/mp2t','.m3u8':'application/vnd.apple.mpegurl','.mp4':'video/mp4'}[f.suffix]))
version=hashlib.sha256(json.dumps({'recipe':'premiere-hls-v1-ai','files':files},sort_keys=True).encode()).hexdigest()[:16]
manifest=dict(version=version,title='Reality is stateful',duration=94,segmentSeconds=6,levels=levels,files=files,source='Harper LiveState film with scene-aligned Kokoro AI narration, 14 December 2026',processing='FFmpeg / H.264 + AAC / aligned six-second GOPs / immutable HLS VOD')
(dest.parent/'release.json').write_text(json.dumps(manifest,indent=2)+'\n');print('Release',version,flush=True)
