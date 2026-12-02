export const policies = Object.freeze({free:{label:'Everyday client',capacity:5,rate:1},paid:{label:'Paying customer',capacity:10,rate:2},scraper:{label:'Busy scraper',capacity:5,rate:1}});
export function snapshot(record, policy, now) {
  const effectiveNow=Math.max(now,record.updatedAt??now);
  const tokens=Math.min(policy.capacity,Math.max(0,record.tokens??policy.capacity)+(effectiveNow-(record.updatedAt??effectiveNow))*policy.rate/1000);
  return {tokens,updatedAt:effectiveNow};
}
export function consume(record,policy,now=Date.now()) {
  const state=snapshot(record,policy,now), allowed=state.tokens>=1;
  return {...state,tokens:allowed?state.tokens-1:state.tokens,allowed,
    accepted:(record.accepted||0)+Number(allowed),rejected:(record.rejected||0)+Number(!allowed),
    retryAfter:allowed?0:Math.max(1,Math.ceil((1-state.tokens)/policy.rate)),
    remaining:Math.floor(allowed?state.tokens-1:state.tokens)};
}
export function validate(data,needsKey=false){
 if(!data||typeof data.session!=='string'||! /^[a-f0-9]{48}$/.test(data.session))throw Object.assign(Error('Start a demo session first.'),{statusCode:400});
 if(needsKey&&!Object.hasOwn(policies,data.key))throw Object.assign(Error('Choose a demo API key.'),{statusCode:400});
 return data;
}

export function policyFor(record,key){return {...policies[key],capacity:record.capacity??policies[key].capacity,rate:record.rate??policies[key].rate};}
export function validateSettings(data){
 validate(data,true);
 if(!Number.isInteger(data.capacity)||data.capacity<1||data.capacity>100||!Number.isInteger(data.rate)||data.rate<1||data.rate>20)throw Object.assign(Error('Choose 1–100 tokens and 1–20 tokens per second.'),{statusCode:400});
 return data;
}
