import {Resource,databases,transaction} from 'harper';
import {randomBytes} from 'node:crypto';
import {policies,consume,snapshot,validate} from './lib/bucket.js';
const {Bucket,DemoQuota}=databases.advent_day02;
const json=data=>({data,headers:{'Cache-Control':'no-store'}});
const fail=(message,statusCode)=>{throw Object.assign(Error(message),{statusCode});};
export class Session extends Resource {
 static path='/day/2/api/session'; allowCreate(){return true;}
 async post(){return transaction(async()=>{
  const now=Date.now(),q=await DemoQuota.lock('sessions',{timeout:3000});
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
 async post(data){const {session,key}=validate(await data,true),policy=policies[key];
  return transaction(async()=>{
   const record=await Bucket.lock(`${session}:${key}`,{timeout:3000});const now=Date.now();
   if(!record.expiresAt||now>=record.expiresAt)fail('This demo session expired. Start a new session.',410);
   const decision=consume(record,policy,now);
   record.update({tokens:decision.tokens,updatedAt:decision.updatedAt,accepted:decision.accepted,rejected:decision.rejected});await record.save();
   return {status:decision.allowed?200:429,headers:{'Cache-Control':'no-store','X-RateLimit-Limit':String(policy.capacity),'X-RateLimit-Remaining':String(decision.remaining),...(decision.allowed?{}:{'Retry-After':String(decision.retryAfter)})},data:{...decision,key,capacity:policy.capacity,rate:policy.rate,serverTime:now,title:decision.allowed?'Request admitted.':`Bucket empty. Retry in ${decision.retryAfter} second${decision.retryAfter===1?'':'s'}.`}};
  });
 }
}
export class State extends Resource {
 static path='/day/2/api/state';allowCreate(){return true;}
 async post(data){const {session}=validate(await data),now=Date.now(),buckets={};
  for(const [key,p] of Object.entries(policies)){
   const r=await Bucket.get(`${session}:${key}`);if(!r||now>=r.expiresAt)fail('This demo session expired. Start a new session.',410);
   buckets[key]={...p,...snapshot(r,p,now),accepted:r.accepted,rejected:r.rejected};
  }
  return json({buckets,serverTime:now});
 }
}
