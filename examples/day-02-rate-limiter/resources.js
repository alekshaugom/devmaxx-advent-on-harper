import { sessionLock } from "../../shared/session-owner.js";
import {Resource, server,databases,transaction} from 'harper';
import {randomBytes} from 'node:crypto';
import {policies,consume,snapshot,validate,policyFor,validateSettings} from './lib/bucket.js';
const {Bucket,DemoQuota}=databases.advent_day02;
const json=data=>({data,headers:{'Cache-Control':'no-store'}});
const fail=(message,statusCode)=>{throw Object.assign(Error(message),{statusCode});};
export class Session extends Resource {
 static path='/day/2/api/session'; allowCreate(){return true;}
 async post(){return transaction(async()=>{
  const now=Date.now(),q=await DemoQuota.lock('sessions',sessionLock(server.hostname, 3000));
  const minute=Math.floor(now/60000),day=Math.floor(now/86400000);
  const count=q.minute===minute?q.count||0:0,daily=q.day===day?q.daily||0:0;
  if(count>=60||daily>=1000)return {status:429,headers:{'Retry-After':'60','Cache-Control':'no-store'},data:{title:'Demo session capacity reached. Please try again later.'}};
  q.update({minute,count:count+1,day,daily:daily+1});await q.save();
  const session=randomBytes(24).toString('hex'),expiresAt=now+3600000;
  for(const [key,p] of Object.entries(policies))await Bucket.put(`${session}:${key}`,{id:`${session}:${key}`,tokens:p.capacity,updatedAt:now,accepted:0,rejected:0,expiresAt});
  return json({session,expiresAt,policies});
 });}
}
export class Attempt extends Resource {
 static path='/day/2/api/request';allowCreate(){return true;}
 async post(data){const {session,key}=validate(await data,true);
  return transaction(async()=>{
   const record=await Bucket.lock(`${session}:${key}`,sessionLock(server.hostname, 3000));const now=Date.now();
   if(!record.expiresAt||now>=record.expiresAt)fail('This demo session expired. Start a new session.',410);
   const policy=policyFor(record,key),decision=consume(record,policy,now);
   const windowStart=now-(record.windowStart||0)>=10000?now:record.windowStart;
   const windowRejected=(windowStart===record.windowStart?record.windowRejected||0:0)+Number(!decision.allowed);
   const alertAt=!decision.allowed&&windowRejected===5?now:record.alertAt||0;
   record.update({tokens:decision.tokens,updatedAt:decision.updatedAt,accepted:decision.accepted,rejected:decision.rejected,windowStart,windowRejected,alertAt});await record.save();
   return {status:decision.allowed?200:429,headers:{'Cache-Control':'no-store','X-RateLimit-Limit':String(policy.capacity),'X-RateLimit-Remaining':String(decision.remaining),...(decision.allowed?{}:{'Retry-After':String(decision.retryAfter)})},data:{...decision,key,revision:record.revision||0,capacity:policy.capacity,rate:policy.rate,serverTime:now,title:decision.allowed?'Request admitted.':`Bucket empty. Retry in ${decision.retryAfter} second${decision.retryAfter===1?'':'s'}.`}};
  });
 }
}
export class State extends Resource {
 static path='/day/2/api/state';allowCreate(){return true;}
 async post(data){const {session}=validate(await data),now=Date.now(),buckets={};
  for(const [key,p] of Object.entries(policies)){
   const r=await Bucket.get(`${session}:${key}`);if(!r||now>=r.expiresAt)fail('This demo session expired. Start a new session.',410);
   const policy=policyFor(r,key);
   buckets[key]={...policy,...snapshot(r,policy,now),accepted:r.accepted,rejected:r.rejected,revision:r.revision||0};
  }
  return json({buckets,serverTime:now});
 }
}

export class Configure extends Resource {
 static path='/day/2/api/configure';allowCreate(){return true;}
 async post(data){const {session,key,capacity,rate}=validateSettings(await data);
  return transaction(async()=>{
   const r=await Bucket.lock(`${session}:${key}`,sessionLock(server.hostname, 3000)),now=Date.now();
   if(!r.expiresAt||now>=r.expiresAt)fail('This demo session expired. Start a new session.',410);
   // Explicit reset: changing a policy fills this bucket but preserves its lifetime totals.
   r.update({capacity,rate,tokens:capacity,updatedAt:now,revision:(r.revision||0)+1,windowStart:now,windowRejected:0});await r.save();
   return json({...policyFor(r,key),tokens:capacity,accepted:r.accepted,rejected:r.rejected,revision:r.revision,serverTime:now});
  });
 }
}
let activeConnections=0;
export class LiveAlerts extends Resource {
 static path='/day/2/api/alerts';allowRead(){return true;}
 connect(incoming){
  if(activeConnections>=32)fail('Live connections are busy.',429);
  const context=this.getContext();activeConnections++;
  return (async function*(){
   let subscription,iterator,authTimer,lifetime;
   const close=()=>iterator?.return?.();
   try{
    const auth=await Promise.race([incoming[Symbol.asyncIterator]().next(),new Promise((_,reject)=>{authTimer=setTimeout(()=>reject(Error('Session handshake timed out.')),5000);})]);
    clearTimeout(authTimer);const {session}=validate(auth.value);
    const first=await Bucket.get(`${session}:free`);if(!first||Date.now()>=first.expiresAt)fail('Session expired.',410);
    subscription=await Bucket.subscribe({omitCurrent:true});iterator=subscription[Symbol.asyncIterator]();
    incoming.on('data',close);incoming.on('close',close);context.signal?.addEventListener('abort',close,{once:true});
    lifetime=setTimeout(close,Math.min(60000,first.expiresAt-Date.now()));lifetime.unref?.();
    const seen=new Map();
    for(const key of Object.keys(policies)){const row=await Bucket.get(`${session}:${key}`);seen.set(key,row?.alertAt||0);}
    yield {ready:true};
    while(true){
     const event=await iterator.next();if(event.done)break;
     const id=event.value.id;if(typeof id!=='string'||!id.startsWith(session+':'))continue;
     const key=id.slice(session.length+1);if(!Object.hasOwn(policies,key))continue;
     const r=await Bucket.get(id);if(!r||Date.now()>=r.expiresAt)break;
     if(r.alertAt>(seen.get(key)||0)){seen.set(key,r.alertAt);yield {type:'pressure',key,at:r.alertAt,threshold:5,windowSeconds:10};}
    }
   }finally{clearTimeout(authTimer);clearTimeout(lifetime);incoming.off?.('data',close);incoming.off?.('close',close);context.signal?.removeEventListener('abort',close);await close();activeConnections--;}
  })();
 }
}
