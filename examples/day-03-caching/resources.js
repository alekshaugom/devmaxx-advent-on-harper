import {Resource,databases,RequestTarget} from 'harper';
import {randomBytes,randomUUID} from 'node:crypto';
import {pages,validate} from './lib/input.js';
const {CacheSession,ProductOrigin,PageCache,OriginVisit}=databases.advent_day03;
const json=data=>({data,headers:{'Cache-Control':'no-store'}});
const fail=(message,statusCode)=>{throw Object.assign(Error(message),{statusCode});};
async function sessionFor(id){const s=await CacheSession.get(id);if(!s||s.deadline<Date.now())fail('Session expired. Start a new experiment.',410);return s;}
async function origin(id,kind) {
 const [session,page]=id.split(':'),s=await sessionFor(session);
 if(s.delay)await new Promise(resolve=>setTimeout(resolve,s.delay));
 const start=performance.now(),product=await ProductOrigin.get(id),readMs=performance.now()-start;
 if(!product)fail('Product not found.',404);
 const fetchId=randomUUID();
 await OriginVisit.put({id:fetchId,session,page,kind,at:Date.now(),readMs,delay:s.delay});
 return {...product,fetchId,readMs};
}
PageCache.sourcedFrom({
 allowStaleWhileRevalidate(){return true;},
 async get(id,context){
  const s=await sessionFor(id.split(':')[0]),product=await origin(id,'cache-fill');
  const fetchedAt=Date.now(),freshUntil=fetchedAt+s.ttl*1000;
  context.expiresAt=freshUntil;
  return {...product,fetchedAt,freshUntil};
 }
});
export class CacheStart extends Resource {
 static path='/day/3/api/session';allowCreate(){return true;}
 async post(body){const config=validate(await body,'session'),session=randomBytes(24).toString('hex');
  await CacheSession.put({id:session,...config,deadline:Date.now()+3600000});
  for(const [i,page] of pages.entries())await ProductOrigin.put({id:`${session}:${page}`,title:['Studio headphones','Pocket camera','Table light'][i],price:[129,249,79][i],version:1});
  return json({session,...config});
 }
}
export class CacheRead extends Resource {
 static path='/day/3/api/request';allowCreate(){return true;}
 async post(body){const {session,page,mode}=validate(await body,'request');await sessionFor(session);
  const startedAt=Date.now(),start=performance.now(),id=`${session}:${page}`;
  let product,disposition;
  if(mode==='direct'){product=await origin(id,'direct');disposition='direct';}
  else {
   const target=new RequestTarget();target.id=id;
   product=await PageCache.get(target,{mustRevalidate:mode==='ttl'});
   disposition=target.loadedFromSource?'fill':product.freshUntil<Date.now()?'stale':product.fetchedAt>=startedAt?'shared':'hit';
  }
  const serverMs=performance.now()-start;
  return json({page,mode,product,disposition,serverMs,serverTime:Date.now()});
 }
}
export class CacheState extends Resource {
 static path='/day/3/api/state';allowCreate(){return true;}
 async post(body){const {session}=validate(await body,'state'),config=await sessionFor(session),products=[];
  for(const page of pages){const id=`${session}:${page}`;let cache=null;
   try{cache=await PageCache.get(id,{onlyIfCached:true});}catch(error){if(error.statusCode!==504&&error.status!==504)throw error;}
   products.push({page,origin:await ProductOrigin.get(id),cache});
  }
  // Inspection reads never go through the origin adapter or refresh a cache entry.
  const visits=[];for await(const row of OriginVisit.search({conditions:[{attribute:'session',value:session}],limit:1000}))visits.push(row);
  return json({config,products,visits,serverTime:Date.now(),visitsCapped:visits.length===1000});
 }
}
export class CacheChange extends Resource {
 static path='/day/3/api/change';allowCreate(){return true;}
 async post(body){const {session,page}=validate(await body,'change');await sessionFor(session);
  const id=`${session}:${page}`;
  // Atomic relative updates keep concurrent clicks from losing changes.
  await ProductOrigin.patch(id,{price:{__op__:'add',value:-5},version:{__op__:'add',value:1}});
  return json({changed:true});
 }
}
export class CacheInvalidate extends Resource {
 static path='/day/3/api/invalidate';allowCreate(){return true;}
 async post(body){const {session,page}=validate(await body,'invalidate');await sessionFor(session);
  await PageCache.invalidate(`${session}:${page}`);return json({invalidated:true});
 }
}
