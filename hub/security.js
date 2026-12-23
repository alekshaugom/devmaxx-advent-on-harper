import { forwardSession, sessionPath, sessionMessage } from './session-routing.js';
import { EXPLORER_ORIGINS, explorerRedirect } from './explorer-routing.js';
import { forwardNight } from './night-routing.js';
import { boothHost, boothOrigin, forwardBooth } from './booth-routing.js';
import { createHmac, randomBytes } from 'node:crypto';
import { busyDetails, busyResponse } from './busy.js';
import { Readable } from 'node:stream';
import { validate as validatePasteInput } from './day04-input.js';
import { validate as validateCacheInput } from './day03-input.js';

export const securityHeaders = {
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'",
  'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'Strict-Transport-Security': 'max-age=31536000'
};
export function reply(status, title, extra = {}) {
  return {status, headers:{...securityHeaders, 'Content-Type':'application/json', 'Cache-Control':'no-store', ...extra}, body:JSON.stringify({status,title})};
}
// Short-lived, bounded, keyed hashes. No raw client addresses are retained or logged.
export function createLimiter({clientLimit=120,totalLimit=600,maxClients=2000}={}) {
  const salt=randomBytes(32); let window=-1,total=0; const clients=new Map();
  const admit = (ip, now=Date.now()) => {
    const current=Math.floor(now/60000);
    if(current!==window){window=current;total=0;clients.clear();}
    const key=createHmac('sha256',salt).update(ip||'unknown').digest('hex');
    const count=clients.get(key)||0;
    const reason=total>=totalLimit?'server':count>=clientLimit?'connection':(!clients.has(key)&&clients.size>=maxClients)?'tracking':null;
    admit.rejection=reason?busyDetails(reason,reason==='server'?totalLimit:reason==='connection'?clientLimit:maxClients,(current+1)*60000,now):null;
    if(reason)return false;
    total++; clients.set(key,count+1); return true;
  };
  return admit;
}
export async function boundedBody(body, maxBytes=8192, timeoutMs=5000) {
  let timer; const iterator=body[Symbol.asyncIterator]();
  try {
    return await Promise.race([(async()=>{const chunks=[];let size=0;
      while(true){const part=await iterator.next();if(part.done)break; const chunk=Buffer.from(part.value);size+=chunk.length;
        if(size>maxBytes)throw Object.assign(new Error('Request body exceeds the allowed size.'),{statusCode:413});chunks.push(chunk);}
      return Buffer.concat(chunks);
    })(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Object.assign(new Error('Request body timed out.'),{statusCode:408})),timeoutMs);})]);
  } finally {clearTimeout(timer);}
}
const staticPaths = new Set(['/', '/day/1', '/day/1/', '/assets/social-preview-v1.png', '/hub.css', '/hub.js', '/days.json', '/assets/harper-white.svg', '/assets/harper-black.svg', '/day/1/style.css', '/day/1/app.js', '/day/1/assets/harper-white.svg', '/day/2', '/day/2/', '/day/2/style.css', '/day/2/app.js', '/day/3', '/day/3/', '/day/3/style.css', '/day/3/app.js']);
staticPaths.add('/assets/social-preview-v2.jpg');
for (let day = 1; day <= 21; day++) staticPaths.add(`/day/${day}/assets/social-preview-v2.jpg`);
for(const file of ['', '/', '/style.css','/app.js','/input.js'])staticPaths.add('/day/4'+file);
for(const day of [1,2,3,4,5,6,7,8,9,10,11])for(const file of ['code.js','code.css','code.json','assets/social-preview-v1.png'])staticPaths.add(`/day/${day}/${file}`);
staticPaths.add('/day/9/booklet.js');
staticPaths.add('/day/10/measurements.json');
for(const file of ['crystal.js','generator.js','snowfall.js'])staticPaths.add(`/day/11/${file}`);
for(const day of [5,6,7,8,9,10,11])for(const file of ['', '/', '/style.css','/app.js','/frame.css'])staticPaths.add(`/day/${day}${file}`);
for(const file of ['', '/', '/index.html', '/style.css', '/app.js', '/model.js', '/frame.css', '/theme.css', '/assets/social-preview-v1.png', '/captions.vtt', '/transcript.txt', '/code.js', '/code.css', '/code.json', '/code-booth.json', '/assets/poster.jpg', '/assets/Figtree-Regular.ttf', '/assets/Figtree-Bold.ttf', '/assets/Caveat.ttf', '/vendor/hls.min.js', '/vendor/HLS-LICENSE.txt'])staticPaths.add('/day/12'+file);
staticPaths.add('/day/13/assets/social-preview-v1.png');
staticPaths.add('/day/14/assets/social-preview-v1.png');
staticPaths.add('/day/15/assets/social-preview-v1.png');
staticPaths.add('/day/12/day-tabs.css');
staticPaths.add('/day/12/booth-wait.js');
for (const file of ['', '/', '/index.html']) staticPaths.add('/day/12/premiere' + file);
for (const file of ['', '/', '/index.html', '/booth.css', '/booth.js', '/prompts.js', '/draft.js', '/availability.js']) staticPaths.add('/day/12/booth' + file);
for(const file of ['', '/', '/index.html', '/app.js', '/style.css', '/frame.css', '/code.css', '/code.js', '/code.json', '/vendor/maplibre-gl.mjs', '/vendor/maplibre-gl-shared.mjs', '/vendor/maplibre-gl-worker.mjs', '/vendor/maplibre-gl.css', '/vendor/LICENSE.txt'])staticPaths.add('/day/13'+file);
for(const file of ['', '/', '/index.html', '/app.js', '/style.css', '/graph3d.js', '/frame.css', '/theme.css', '/code.css', '/code.js', '/code.json'])staticPaths.add('/day/14'+file);
for(const file of ['', '/', '/index.html', '/app.js', '/offers.css', '/offers.js', '/style.css', '/frame.css', '/code.js', '/code.css', '/code.json'])staticPaths.add('/day/15'+file);
for(const file of ['', '/', '/index.html', '/app.js', '/model.js', '/scene.js', '/floor-controls.js', '/style.css', '/frame.css', '/code.js', '/code.css', '/code.json'])staticPaths.add('/day/16'+file);
for(const file of ['', '/', '/index.html', '/app.js', '/game.js', '/assets/social-preview-v1.png', '/frame.css', '/code.js', '/code.css', '/code.json', '/scene.js', '/style.css', '/press-start-2p-latin-400-normal.woff2', '/space-grotesk-latin-400-normal.woff2', '/space-grotesk-latin-700-normal.woff2'])staticPaths.add('/day/19'+file);
export function requestClass(request) {
  if(request.pathname.startsWith('/day/30/'))return 'static';
  if(request.pathname==='/day/29/api/market')return 'exchange';
  if(request.pathname.startsWith('/day/29/'))return 'static';
  if(request.pathname==='/day/26/api/lodge')return request.method==='POST'?'marketWrite':'marketRead';
  if(request.pathname.startsWith('/day/26/'))return 'static';
  if(['/day/28/api/town','/day/28/mcp'].includes(request.pathname))return 'commons';
  if(request.pathname.startsWith('/day/28/'))return 'static';
  if(request.pathname.startsWith('/day/31/api/'))return 'midnight';
  if(request.pathname.startsWith('/day/27/api/'))return 'village';
  if(request.pathname.startsWith('/day/31/'))return 'static';
  if(request.pathname.startsWith('/day/27/'))return 'static';
  if (['GET','HEAD'].includes(request.method) && request.pathname.startsWith('/day/25/'))
    return request.pathname.startsWith('/day/25/api/') ? 'read' : 'static';
  if(request.pathname==='/day/23/api/checkout')return 'marketWrite';
  if(request.pathname==='/day/24/api/parcels')return 'marketRead';
  if(request.pathname.startsWith('/day/23/') || request.pathname.startsWith('/day/24/'))return 'static';
  if(request.pathname==='/day/22/api/sync')return 'driveSync';
  if(request.pathname.startsWith('/day/22/'))return 'static';

  if(request.pathname==='/day/19/api/play')return 'chimneyWrite';
  if(request.pathname==='/day/18/api/sync')return 'folioSync';
  if(request.pathname.startsWith('/day/18/'))return 'static';
  if(request.pathname==='/day/17/api/partitions')return 'shardRead';
  if(request.pathname.startsWith('/day/17/'))return 'static';
  if(request.pathname==='/day/20/api/probe')return 'pulseProbe';
  if(request.pathname.startsWith('/day/20/api/'))return 'pulseRead';
  if(request.pathname.startsWith('/day/20/'))return 'static';
  if(request.pathname.startsWith('/day/21/api/'))return request.method==='POST'?'workshopWrite':'workshopRead';
  if(request.pathname.startsWith('/day/21/')||['/day/16/live/','/day/16/live/index.html','/day/16/live.js','/day/16/workshop.css'].includes(request.pathname))return 'static';
  if(request.pathname.startsWith('/day/16/api/'))return request.method==='POST'?'workshopWrite':'workshopRead';
  if(request.pathname.startsWith('/day/15/api/'))return request.method==='POST'?'marketWrite':'marketRead';
  if(request.pathname.startsWith('/day/14/api/'))return request.method==='POST'?'explorerWrite':'explorerRead';
  if(request.pathname==='/day/13/api/presence')return 'nightPresence';
  if(request.pathname==='/day/13/api/city/join')return 'nightJoin';
  if(request.pathname.startsWith('/day/13/api/'))return request.method==='POST'?'chatWrite':'chatRead';
  if (request.pathname.startsWith('/day/12/api/booth/')) return request.method === 'POST' ? 'boothWrite' : 'premiereRead';
  if (request.pathname.startsWith('/day/12/media/')) return 'premiereMedia';
  if (request.pathname.startsWith('/day/12/api/')) return request.method==='POST'?'premiereWrite':'premiereRead';
  if (request.pathname.startsWith('/day/11/api/')) return request.method==='POST'?'snowflakeWrite':'snowflakeRead';
  if (request.pathname.startsWith('/day/10/api/')) return 'riverRead';
  if (request.pathname.startsWith('/day/9/api/')) return request.method==='POST'?'chatWrite':'chatRead';
  if (request.pathname.startsWith('/day/8/api/')) return request.method==='POST'?'chatWrite':'chatRead';
  if (request.pathname.startsWith('/day/7/api/')) return request.method==='POST'?'chatWrite':'chatRead';
  if (/^\/day\/[56789](?:\/|$)/.test(request.pathname)) {
    if(staticPaths.has(request.pathname)&&['GET','HEAD'].includes(request.method))return 'static';
    if(request.pathname==='/day/6/api/state')return 'weekendRead';
    return request.method==='POST'?'weekendWrite':'weekendRead';
  }
  if (/^\/day\/4\/api\/(create|sample)$/.test(request.pathname) && request.method==='POST') return 'pasteWrite';
  if (request.pathname.startsWith('/day/4/')) return staticPaths.has(request.pathname) && ['GET','HEAD'].includes(request.method) ? 'static' : 'pasteRead';
  if (request.pathname === '/day/3/api/state' && request.method === 'POST') return 'read';
  if (request.pathname === '/day/3/api/request' && request.method === 'POST') return 'demo';
  if (request.pathname === '/day/2/api/state' && request.method === 'POST') return 'read';
  if (request.pathname === '/day/2/api/request' && request.method === 'POST') return 'demo';
  if (request.method === 'POST') return 'write';
  if (['GET','HEAD'].includes(request.method) && staticPaths.has(request.pathname)) return 'static';
  if (['GET','HEAD'].includes(request.method) && /^\/day\/1\/api\/(dashboard|totals|live-totals|click-events|link-events)$/.test(request.pathname)) return 'read';
  return 'action';
}
export function installSecurity(server, observe, schedule) {
  // Separate counters and concurrency pools: browsing cannot consume write capacity.
  const policies = {
    exchange:{admit:createLimiter({clientLimit:120,totalLimit:1800}),active:0,concurrent:32,label:'exchange requests'},
    commons:{admit:createLimiter({clientLimit:150,totalLimit:1200}),active:0,concurrent:20,label:'commons requests'},
    midnight:{admit:createLimiter({clientLimit:240,totalLimit:1800}),active:0,concurrent:32,label:'midnight requests'},
    village:{admit:createLimiter({clientLimit:240,totalLimit:1800}),active:0,concurrent:32,label:'village requests'},
    driveSync:{admit:createLimiter({clientLimit:180,totalLimit:1200}),active:0,concurrent:24,label:'drive requests'},
    chimneyWrite:{admit:createLimiter({clientLimit:600,totalLimit:4800}),active:0,concurrent:32,label:'Chimney Drop actions'},
    folioSync:{admit:createLimiter({clientLimit:3600,totalLimit:24000}),active:0,concurrent:64,label:'document syncs'},
    shardRead:{admit:createLimiter({clientLimit:100,totalLimit:900}),active:0,concurrent:12,label:'shard snapshots'},
    pulseProbe:{admit:createLimiter({clientLimit:12,totalLimit:60}),active:0,concurrent:6,label:'replication probes'},
    pulseRead:{admit:createLimiter({clientLimit:240,totalLimit:2400}),active:0,concurrent:64,label:'observatory requests'},
    workshopWrite:{admit:createLimiter({clientLimit:100,totalLimit:1200}),active:0,concurrent:16,label:'workshop batches and controls'},
    workshopRead:{admit:createLimiter({clientLimit:100,totalLimit:1200}),active:0,concurrent:24,label:'workshop snapshots'},
    marketWrite:{admit:createLimiter({clientLimit:120,totalLimit:600}),active:0,concurrent:24,label:'Christmas Market actions'},
    marketRead:{admit:createLimiter({clientLimit:120,totalLimit:900}),active:0,concurrent:24,label:'Christmas Market reads'},
    explorerWrite:{admit:createLimiter({clientLimit:30,totalLimit:120}),active:0,concurrent:8,label:'explorer actions'},
    explorerRead:{admit:createLimiter({clientLimit:180,totalLimit:1200}),active:0,concurrent:16,label:'explorer reads'},
    boothWrite:{admit:createLimiter({clientLimit:20,totalLimit:60}),active:0,concurrent:2,label:'booth requests'},
    premiereMedia:{admit:createLimiter({clientLimit:360,totalLimit:3000}),active:0,concurrent:48,label:'media requests'},
    premiereRead:{admit:createLimiter({clientLimit:60,totalLimit:300}),active:0,concurrent:12,label:'media catalog reads'},
    premiereWrite:{admit:createLimiter({clientLimit:30,totalLimit:300}),active:0,concurrent:8,label:'playback reports'},
    snowflakeWrite:{admit:createLimiter({clientLimit:60,totalLimit:300}),active:0,concurrent:12,label:'snowflake generation requests'},
    snowflakeRead:{admit:createLimiter({clientLimit:120,totalLimit:600}),active:0,concurrent:16,label:'snowflake reads'},
    riverRead:{admit:createLimiter({clientLimit:120,totalLimit:300}),active:0,concurrent:8,label:'river search requests'},
    nightPresence:{admit:createLimiter({clientLimit:600,totalLimit:6000}),active:0,concurrent:40,label:'city presence'},
    nightJoin:{admit:createLimiter({clientLimit:30,totalLimit:100}),active:0,concurrent:10,label:'city joins'},
    chatWrite:{admit:createLimiter({clientLimit:180,totalLimit:1200}),active:0,concurrent:16,label:'chat actions'},
    chatRead:{admit:createLimiter({clientLimit:240,totalLimit:1800}),active:0,concurrent:40,label:'chat reads'},
    weekendWrite:{admit:createLimiter({clientLimit:40,totalLimit:80}),active:0,concurrent:8,label:'weekend demo actions'},
    weekendRead:{admit:createLimiter({clientLimit:180,totalLimit:600}),active:0,concurrent:24,label:'weekend demo reads'},
    pasteWrite:{admit:createLimiter({clientLimit:5,totalLimit:30,maxClients:1000}),active:0,concurrent:4,label:'paste creation requests'},
    pasteRead:{admit:createLimiter({clientLimit:120,totalLimit:600,maxClients:2000}),active:0,concurrent:16,label:'paste reads and deletion requests'},
    demo: {admit:createLimiter({clientLimit:300,totalLimit:3000}),active:0,concurrent:48,label:'rate-limiter demo requests'},
    write: {admit:createLimiter({clientLimit:120,totalLimit:600}), active:0, concurrent:32, label:'link-submission requests'},
    read: {admit:createLimiter({clientLimit:600,totalLimit:6000,maxClients:10000}), active:0, concurrent:128, label:'dashboard requests'},
    action: {admit:createLimiter({clientLimit:300,totalLimit:3000,maxClients:10000}), active:0, concurrent:64, label:'redirect and other requests'}
  };
  // Only allowlisted application resources accept WebSockets; raw table access stays closed.
  const upgradeLimit=createLimiter({clientLimit:30,totalLimit:300});
  server.upgrade?.((request,socket,head,next)=>{
    if(request.isOperationsServer)return next(request,socket,head);
    const header=name=>request.headers?.get?.(name) ?? request.headers?.[name];
    const path=request.pathname ?? new URL(request.url,'http://localhost').pathname;
    const origins=new Set(['https://2026.devmaxx-advent.harperfabric.com','https://1ir-us-central1-a-1.2026.devmaxx-advent.harperfabric.com','https://4hw-us-west4-a-1.2026.devmaxx-advent.harperfabric.com','http://localhost:10426','http://127.0.0.1:10426']);
    if((!schedule || schedule.allows(path)) && ['/day/1/api/live-totals','/day/2/api/alerts','/day/9/api/live','/day/18/api/live','/day/19/api/live'].includes(path) && origins.has(header('origin')) && !header('sec-websocket-protocol') && upgradeLimit(request.ip))return next(request,socket,head);
    socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
  },{name:'advent-readonly-totals-websocket',runFirst:true});
  server.http(async(request,next)=>{
    // This root-mounted hub owns the public interface; include unknown/encoded paths
    // so alternate URL spellings cannot bypass admission. Keep Fabric status/ops intact.
    const path=request.pathname;
    if(request.isOperationsServer || path==='/status')return next(request);
    // Reject malformed writes before the calendar checks whether the day is open.
    if(request.method==='POST' && (path.includes('//') || path.includes('%')))return reply(400,'Invalid request path.');
    if(schedule && !schedule.allows(path))return reply(404,'Day unavailable.');
    const crawlRedirect=explorerRedirect(path,server.hostname);if(crawlRedirect)return crawlRedirect;
    const booth = path.startsWith('/day/12/booth') || path.startsWith('/day/12/api/booth/') || path.startsWith('/day/12/premiere') || ['/day/12','/day/12/','/day/12/index.html'].includes(path);
    if (booth && !boothHost(request.headers.get('host') || '')) return reply(404,'This booth is not available on this host.');
    if (booth && request.method === 'POST' && !boothOrigin(request.headers.get('origin'))) return reply(403,'Use the booth website to publish.');
    if(path==='/day/21/api/command' && request.method==='POST' && !['http://localhost:10426','http://127.0.0.1:10426','https://2026.devmaxx-advent.harperfabric.com','https://1ir-us-central1-a-1.2026.devmaxx-advent.harperfabric.com','https://4hw-us-west4-a-1.2026.devmaxx-advent.harperfabric.com'].includes(request.headers.get('origin')))return reply(403,'Use the workshop website.');
    if(path.startsWith('/day/14/api/') && request.method==='POST' && !EXPLORER_ORIGINS.has(request.headers.get('origin')||''))return reply(403,'Use the Explorer website to start or change a crawl.');
    if(!['GET','HEAD','POST','OPTIONS'].includes(request.method))return reply(405,'Method not supported by this demo.');
    const policy=policies[requestClass(request)];
    if(policy && !policy.admit(request.ip)) {
      const details={...policy.admit.rejection}; details.detail=details.detail.replace(' requests',` ${policy.label}`).replace('Tabs and background updates share this allowance.', policy.label==='link-submission requests'?'Only submission attempts count; opening pages does not.':'This allowance is separate from link creation.');
      return busyResponse(request,details,securityHeaders);
    }
    if(policy?.active>=policy?.concurrent)return busyResponse(request,busyDetails('capacity',policy.concurrent,Date.now()+60000),securityHeaders);
    if(policy)policy.active++;
    const started = observe && performance.now();
    let action, status, peer;
    try {
      if(request.method==='POST') {
        if(path.startsWith('/day/7/') && request.headers.get('origin') && !EXPLORER_ORIGINS.has(request.headers.get('origin')))return reply(403,'Use the same site to send chat requests.');
        if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))return reply(415,'Send application/json.');
        if(request.headers.get('content-encoding') && request.headers.get('content-encoding')!=='identity')return reply(415,'Compressed request bodies are not supported.');
        const maxBody=path==='/day/22/api/sync'?48000:path==='/day/18/api/sync'?196608:path==='/day/16/api/ingest'?16000:path==='/day/12/api/booth/publish'?5400000:path==='/day/4/api/create'?400000:path==='/day/4/api/list'?12000:8192;
        if(Number(request.headers.get('content-length'))>maxBody)return reply(413,'Request body exceeds the allowed size.');
        const original=request.body;
        try {
          const bytes=await boundedBody(original,maxBody,booth?20000:5000);
          let parsed;try {parsed=JSON.parse(bytes.toString('utf8'));}catch{return reply(400,'Provide valid JSON.');}
          let clean;
          if(path==='/day/28/api/town' || path==='/day/28/mcp' || path==='/day/31/api/room' || path==='/day/29/api/market' || path==='/day/27/api/room' || path==='/day/26/api/lodge' || path==='/day/24/api/parcels' || path==='/day/23/api/checkout' || path==='/day/22/api/sync' || path==='/day/19/api/play' || path==='/day/18/api/sync' || path==='/day/17/api/partitions' || path.startsWith('/day/21/api/') || path.startsWith('/day/20/api/') || path.startsWith('/day/16/api/') || path.startsWith('/day/15/api/') || path.startsWith('/day/14/api/') || path.startsWith('/day/13/api/') || path.startsWith('/day/12/api/booth/') || path==='/day/12/api/measurements' || path==='/day/11/api/generate' || path==='/day/10/api/search' || /^\/day\/[56789]\/api\/[a-z]+$/.test(path)) {
            if(!parsed || typeof parsed!=='object' || Array.isArray(parsed))return reply(400,'Send a JSON object.');
            clean=parsed; // Each weekend resource validates and allowlists its own fields.
          } else if(/^\/day\/4\/api\/(create|sample|delete|list)$/.test(path)) {
            clean=validatePasteInput(parsed,path.split('/').pop());
          } else if(/^\/day\/3\/api\/(session|state|request|change|invalidate)$/.test(path)) {
            clean=validateCacheInput(parsed,path.split('/').pop());
          } else if(['/day/2/api/session','/day/2/api/request','/day/2/api/state','/day/2/api/configure'].includes(path)) {
            if(!parsed || typeof parsed!=='object' || Array.isArray(parsed))return reply(400,'Send a JSON object.');
            if(path==='/day/2/api/session')clean={};
            else {
              if(typeof parsed.session!=='string'||! /^[a-f0-9]{48}$/.test(parsed.session))return reply(400,'Start a demo session first.');
              clean={session:parsed.session};
              if(['/day/2/api/request','/day/2/api/configure'].includes(path)){
                if(!['free','paid','scraper'].includes(parsed.key))return reply(400,'Choose a demo API key.');
                clean.key=parsed.key;
                if(path==='/day/2/api/configure'){
                  if(!Number.isInteger(parsed.capacity)||parsed.capacity<1||parsed.capacity>100||!Number.isInteger(parsed.rate)||parsed.rate<1||parsed.rate>20)return reply(400,'Choose 1–100 tokens and 1–20 tokens per second.');
                  clean.capacity=parsed.capacity;clean.rate=parsed.rate;
                }
              }
            }
          } else {
            if(!parsed || typeof parsed.campaign!=='string' || typeof parsed.destination!=='string')return reply(400,'Provide a link name and destination URL.');
            if(parsed.campaign.length>80 || parsed.destination.length>2048)return reply(400,'Link name or destination URL is too long.');
            clean={campaign:parsed.campaign,destination:parsed.destination};
          }
          if (observe) {
            const kind = path === '/day/28/mcp' ? (clean.method === 'tools/call' ? clean.params?.name : clean.method)
              : path === '/day/20/api/presence' ? (Number.isInteger(clean.day) && typeof clean.action === 'string' ? clean.day + '/' + clean.action : undefined)
              : path === '/day/31/api/room' ? (typeof clean.launch === 'string' ? 'launch' : undefined)
              : path === '/day/27/api/room' ? (typeof clean.text === 'string' ? 'send' : undefined)
              : path === '/day/18/api/sync' ? clean?.action?.type : clean?.action;
            if (typeof kind === 'string') action = kind;
          }
          const sanitized=Buffer.from(JSON.stringify(clean));
          Object.defineProperty(request,'body',{value:Readable.from([sanitized]),configurable:true});
        } catch(error) {
          original.afterResponse?.(()=>original.destroy?.());
          return reply(error.statusCode||400,error.statusCode?error.message:'Unable to read request body.');
        }
      }
      if(schedule && path==='/days.json' && ['GET','HEAD'].includes(request.method)) {
        status=200;
        const {calendar, refreshAfter} = schedule.snapshot();
        const headers = {...securityHeaders,'Content-Type':'application/json','Cache-Control':'no-store'};
        if(refreshAfter)headers['X-Advent-Refresh-Ms']=String(refreshAfter);
        return {status,headers,body:request.method==='HEAD'?'':JSON.stringify(calendar)};
      }
      // Record a hop only when the internal fetch returned a response.
      const relay = async (url, options) => {
        const result = await fetch(url, options);
        peer = new URL(url).hostname;
        return result;
      };
      const response = (await forwardSession(request,server.hostname,relay))
        || (await forwardNight(request,server.hostname,relay))
        || (await forwardBooth(request,server.hostname,relay))
        || await next(request);
      if (path === '/day/31/api/room' || path === '/day/29/api/market' || path === '/day/28/api/town' || path === '/day/28/mcp' || path === '/day/27/api/room' || path === '/day/18/api/sync' || path === '/day/22/api/sync') {
        const headers = response?.headers;
        peer = headers?.get?.('x-pulse-peer') ?? headers?.['x-pulse-peer'];
      }
      status = response?.status ?? 200;
      if (sessionPath(path) && (status >= 500 || status === 423)) {
        if (response.body instanceof ReadableStream) await response.body.cancel().catch(()=>{});
        return reply(status, sessionMessage(path), {'Retry-After':'5'});
      }
      const pageHeaders = ['/day/28/','/day/28/index.html'].includes(path)
        ? {...securityHeaders, 'Content-Security-Policy': securityHeaders['Content-Security-Policy'].replace("connect-src 'self'", "connect-src 'self' https://api.openai.com/v1/responses https://api.anthropic.com/v1/messages")}
        : (path.startsWith('/day/18/') || path.startsWith('/day/19/')) ? {...securityHeaders, 'Content-Security-Policy': securityHeaders['Content-Security-Policy'].replace("connect-src 'self'", "connect-src 'self' ws://localhost:10426 ws://127.0.0.1:10426 wss://2026.devmaxx-advent.harperfabric.com wss://*.2026.devmaxx-advent.harperfabric.com")} : path.startsWith('/day/13/') ? {...securityHeaders, 'Content-Security-Policy': securityHeaders['Content-Security-Policy'].replace("connect-src 'self'", "connect-src 'self' https://tiles.openfreemap.org").replace("img-src 'self' data:", "img-src 'self' data: blob:") + "; worker-src 'self'"} : path === '/day/10/' || path === '/day/10/index.html'
        ? {...securityHeaders, 'Content-Security-Policy': securityHeaders['Content-Security-Policy'].replace("img-src 'self' data:", "img-src 'self' data: https://tile.openstreetmap.org") + "; frame-src https://www.openstreetmap.org/export/embed.html"}
        : path.startsWith('/day/12/') ? {...securityHeaders, 'Content-Security-Policy': securityHeaders['Content-Security-Policy'] + "; media-src 'self' blob:"} : securityHeaders;
      if (booth) { pageHeaders['Permissions-Policy'] = 'camera=(self), microphone=(self), geolocation=(), payment=()'; pageHeaders['X-Robots-Tag']='noindex, nofollow, noarchive'; }
      if(response?.handlesHeaders && response.body?.on)response.body.on('headers', outgoing=>{for(const [key,value] of Object.entries(pageHeaders))outgoing.setHeader(key,value);if(path.startsWith('/day/7/'))outgoing.setHeader('X-Robots-Tag','noindex, nofollow, noarchive');});
      if(response){response.headers ||= {};
        if(path.startsWith('/day/4/') || path.startsWith('/day/7/')){if(typeof response.headers.set==='function')response.headers.set('X-Robots-Tag','noindex, nofollow, noarchive');else response.headers['X-Robots-Tag']='noindex, nofollow, noarchive';}
for(const [key,value] of Object.entries(pageHeaders)){
        if(typeof response.headers.set==='function')response.headers.set(key,value);else response.headers[key]=value;
      }}
      return response;
    } catch(error) {status=error.statusCode||500;if(sessionPath(path) && (status>=500 || status===423))return reply(status,sessionMessage(path),{'Retry-After':'5'});return reply(error.statusCode||500,error.statusCode && error.statusCode<500?error.message:'The request could not be completed.');}
    finally{
      if(policy)policy.active--;
      if(observe && status)try {observe(request, action, status, performance.now()-started, peer);} catch { /* Telemetry cannot block the application. */ }
    }
  },{name:'advent-security',runFirst:true});
}
