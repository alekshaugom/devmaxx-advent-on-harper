import { createHmac, randomBytes } from 'node:crypto';
import { busyDetails, busyResponse } from './busy.js';
import { Readable } from 'node:stream';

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
        if(size>maxBytes)throw Object.assign(new Error('Request body exceeds 8 KB.'),{statusCode:413});chunks.push(chunk);}
      return Buffer.concat(chunks);
    })(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Object.assign(new Error('Request body timed out.'),{statusCode:408})),timeoutMs);})]);
  } finally {clearTimeout(timer);}
}
export function installSecurity(server) {
  const admit=createLimiter(); let inFlight=0;
  // This demo uses SSE only. Reject upgrades before allocating a WebSocket.
  server.upgrade?.((request,socket,head,next)=>{
    if(request.isOperationsServer)return next(request,socket,head);
    socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
  },{name:'advent-no-websockets',runFirst:true});
  server.http(async(request,next)=>{
    // This root-mounted hub owns the public interface; include unknown/encoded paths
    // so alternate URL spellings cannot bypass admission. Keep Fabric status/ops intact.
    const path=request.pathname;
    if(request.isOperationsServer || path==='/status')return next(request);
    if(!['GET','HEAD','POST','OPTIONS'].includes(request.method))return reply(405,'Method not supported by this demo.');
    if(!admit(request.ip))return busyResponse(request,admit.rejection,securityHeaders);
    if(inFlight>=64)return busyResponse(request,busyDetails('capacity',64,Date.now()+60000),securityHeaders);
    inFlight++;
    try {
      if(request.method==='POST') {
        if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))return reply(415,'Send application/json.');
        if(request.headers.get('content-encoding') && request.headers.get('content-encoding')!=='identity')return reply(415,'Compressed request bodies are not supported.');
        if(Number(request.headers.get('content-length'))>8192)return reply(413,'Request body exceeds 8 KB.');
        const original=request.body;
        try {
          const bytes=await boundedBody(original);
          let parsed;try {parsed=JSON.parse(bytes.toString('utf8'));}catch{return reply(400,'Provide valid JSON.');}
          if(!parsed || typeof parsed.campaign!=='string' || typeof parsed.destination!=='string')return reply(400,'Provide a link name and destination URL.');
          if(parsed.campaign.length>80 || parsed.destination.length>2048)return reply(400,'Link name or destination URL is too long.');
          // Only two bounded strings reach Harper's downstream deserializer. Drop
          // nested/unknown keys before any streaming JSON assembler handles input.
          const sanitized=Buffer.from(JSON.stringify({campaign:parsed.campaign,destination:parsed.destination}));
          Object.defineProperty(request,'body',{value:Readable.from([sanitized]),configurable:true});
        } catch(error) {
          original.afterResponse?.(()=>original.destroy?.());
          return reply(error.statusCode||400,error.statusCode?error.message:'Unable to read request body.');
        }
      }
      const response=await next(request);
      if(response?.handlesHeaders && response.body?.on)response.body.on('headers', outgoing=>{for(const [key,value] of Object.entries(securityHeaders))outgoing.setHeader(key,value);});
      if(response){response.headers ||= {};for(const [key,value] of Object.entries(securityHeaders)){
        if(typeof response.headers.set==='function')response.headers.set(key,value);else response.headers[key]=value;
      }}
      return response;
    } catch(error) {return reply(error.statusCode||500,error.statusCode && error.statusCode<500?error.message:'The request could not be completed.');}
    finally{inFlight--;}
  },{name:'advent-security',runFirst:true});
}
