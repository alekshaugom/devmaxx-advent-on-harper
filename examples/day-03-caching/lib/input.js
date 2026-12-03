export const pages = ['headphones','camera','lamp'];
export function validate(body, action) {
 const fail=message=>{throw Object.assign(Error(message),{statusCode:400});};
 if(!body||typeof body!=='object'||Array.isArray(body))fail('Send a JSON object.');
 if(action==='session') {
  const {ttl=10,delay=0}=body;
  if(![3,10,30].includes(ttl)||![0,250,800].includes(delay))fail('Choose a listed TTL and origin delay.');
  return {ttl,delay};
 }
 if(typeof body.session!=='string'||! /^[a-f0-9]{48}$/.test(body.session))fail('Start a session first.');
 const out={session:body.session};
 if(action==='state')return out;
 if(!pages.includes(body.page))fail('Choose a product page.');
 out.page=body.page;
 if(action==='request') {
  if(!['direct','ttl','swr'].includes(body.mode))fail('Choose a cache strategy.');
  out.mode=body.mode;
 }
 return out;
}
