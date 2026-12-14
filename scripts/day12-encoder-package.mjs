import {mkdir,readFile,writeFile,copyFile,chmod,cp,readdir,readlink,lstat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
const root=resolve(import.meta.dirname,'..');
const release='autobuild-2026-12-14-12-45';
const name='ffmpeg-n8.1.4-24-ge1b5b997de-linux64-gpl-shared-8.1';
const url=`https://github.com/FFmpeg-Builds/FFmpeg-Builds/releases/download/${release}/${name}.tar.xz`;
const digest='ce8b0f2d99bdc5431675f2786e1d3d22d95d35d7c54f12f95842c686528d05eb';
export async function packageEncoder(dest){
 const cache=resolve(root,'output/day12/encoder-cache');await mkdir(cache,{recursive:true});
 const archive=resolve(cache,name+'.tar.xz');
 let bytes;try{bytes=await readFile(archive);}catch{}
 if(!bytes){const response=await fetch(url);if(!response.ok)throw Error('Encoder download failed');bytes=Buffer.from(await response.arrayBuffer());}
 if(createHash('sha256').update(bytes).digest('hex')!==digest)throw Error('Encoder checksum mismatch');
 await writeFile(archive,bytes);
 execFileSync('tar',['-xJf',archive,'-C',cache]);
 const target=resolve(dest,'days/12/lib/encoder/bin');await mkdir(target,{recursive:true});
 for(const command of ['ffmpeg','ffprobe']){await copyFile(resolve(cache,name,'bin',command),resolve(target,command));await chmod(resolve(target,command),0o755);}
 await cp(resolve(cache,name,'lib'),resolve(target,'../lib'),{recursive:true,verbatimSymlinks:true});
 for(const file of ['LICENSE.txt'])await copyFile(resolve(cache,name,file),resolve(target,file));
 await writeFile(resolve(target,'SOURCE.txt'),`FFmpeg 8.1 GPL build. Release: ${url}\nSHA256: ${digest}\nBuild recipes and dependency source references: https://github.com/FFmpeg-Builds/FFmpeg-Builds/tree/${release}\nFFmpeg source: https://github.com/FFmpeg/FFmpeg/tree/e1b5b997de\n`);
 for(const entry of await readdir(resolve(target,'../lib'))){const file=resolve(target,'../lib',entry);if((await lstat(file)).isSymbolicLink() && (await readlink(file)).startsWith('/'))throw Error('Encoder library link must be portable');}
 if(process.platform==='linux')for(const tool of ['ffmpeg','ffprobe'])execFileSync(resolve(target,tool),['-version'],{env:{...process.env,LD_LIBRARY_PATH:resolve(target,'../lib')},stdio:'ignore'});
 console.log('Day 12: checksum-verified Linux FFmpeg and ffprobe packaged.');
}
