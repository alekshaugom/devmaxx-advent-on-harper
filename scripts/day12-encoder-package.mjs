import {gzipSync} from 'node:zlib';
import {loadLibraries} from '../examples/day-12-premiere/lib/encoder-libraries.js';
import {mkdtemp} from 'node:fs/promises';
import {mkdir,readFile,writeFile,copyFile,chmod,rm,readdir,lstat} from 'node:fs/promises';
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
 // Harper's uploader follows symlinks. Shipping all three FFmpeg aliases
 // triples the library payload; runtime loaders only need the SONAME files.
 const libraries=resolve(target,'../lib');await rm(libraries,{recursive:true,force:true});await mkdir(libraries,{recursive:true});
 const names=(await readdir(resolve(cache,name,'lib'))).filter(file=>/^lib[a-z]+\.so\.\d+$/.test(file));
 if(names.length!==7)throw Error('Unexpected FFmpeg runtime library set');
 for(const file of names)await copyFile(resolve(cache,name,'lib',file),resolve(libraries,file));
 for(const file of ['LICENSE.txt'])await copyFile(resolve(cache,name,file),resolve(target,file));
 await writeFile(resolve(target,'SOURCE.txt'),`FFmpeg 8.1 GPL build. Release: ${url}\nSHA256: ${digest}\nBuild recipes and dependency source references: https://github.com/FFmpeg-Builds/FFmpeg-Builds/tree/${release}\nFFmpeg source: https://github.com/FFmpeg/FFmpeg/tree/e1b5b997de\n`);
 for(const entry of await readdir(resolve(target,'../lib'))){const file=resolve(target,'../lib',entry);if(!(await lstat(file)).isFile())throw Error('Encoder runtime library must be a regular file');}
 let runtime = libraries;
 let checkDir;
 if (process.env.ADVENT_REUSE_PREMIERE === '1') {
   const manifest = [];
   for (const file of names) {
     const path = resolve(libraries, file);
     const data = await readFile(path);
     manifest.push({name:file, size:data.length, sha256:createHash('sha256').update(data).digest('hex')});
     await writeFile(path+'.gz',gzipSync(data));
     await rm(path);
   }
   await writeFile(resolve(libraries,'libraries.json'),JSON.stringify(manifest));
   checkDir = await mkdtemp(resolve(cache,'verify-'));
   runtime = await loadLibraries(libraries, checkDir);
 }
 if(process.platform==='linux')for(const tool of ['ffmpeg','ffprobe'])execFileSync(resolve(target,tool),['-version'],{env:{...process.env,LD_LIBRARY_PATH:runtime},stdio:'ignore'});
 if(process.platform==='linux')execFileSync(resolve(target,'ffmpeg'),['-hide_banner','-loglevel','error','-f','lavfi','-i','color=c=black:s=64x64:r=10','-t','0.2','-c:v','libx264','-threads','1','-f','null','-'],{env:{...process.env,LD_LIBRARY_PATH:runtime},stdio:'ignore'});
 if(checkDir)await rm(checkDir,{recursive:true,force:true});
 console.log('Day 12: checksum-verified Linux FFmpeg and ffprobe packaged without duplicate library aliases.');
}
