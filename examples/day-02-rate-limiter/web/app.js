const $=s=>document.querySelector(s),keys=['free','paid','scraper'];
let session=sessionStorage.getItem('day2-session'),states={},running=false,pending=false,blockedUntil=0;
const names={free:'Everyday client',paid:'Paying customer',scraper:'Busy scraper'};
const cards=new Map();
for(const key of keys){
 const card=document.createElement('article');card.className='bucket-card';
 card.innerHTML=`<h2>${names[key]}</h2><p>${key==='paid'?'10 tokens · refills 2 / second':'5 tokens · refills 1 / second'}</p><div class="vessel"><div class="water"></div><span class="token-label">—</span></div><div class="bucket-counts"><span><strong class="accepted">0</strong>ADMITTED</span><span><strong class="rejected">0</strong>LIMITED</span></div>`;
 $('#buckets').append(card);cards.set(key,card);
}
function status(message){$('#status').textContent=message;}
function buttons(){for(const id of ['single','burst','rush'])$('#'+id).disabled=!session||running||Date.now()<blockedUntil;}
async function api(path,data){
 const response=await fetch('/day/2/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(12000),cache:'no-store'});
 let body;try{body=await response.json();}catch{throw Error('The demo could not read the server response. Please try again.');}
 if(response.status===410){session=null;sessionStorage.removeItem('day2-session');$('#restart').hidden=false;buttons();}
 if(!response.ok&&!(path==='request'&&response.status===429&&typeof body.allowed==='boolean')){
  if(response.status===429){blockedUntil=Date.now()+Math.max(1,Number(response.headers.get('Retry-After'))||60)*1000;buttons();}
  throw Error(body.title||body.message||'The demo is temporarily unavailable. Please try again.');
 }
 return {body,status:response.status,retry:response.headers.get('Retry-After')};
}
function apply(key,s){
 const old=states[key];if(old&&(s.accepted+s.rejected)<(old.accepted+old.rejected))return;
 states[key]={...s,received:performance.now()};const card=cards.get(key);card.querySelector('.accepted').textContent=s.accepted;card.querySelector('.rejected').textContent=s.rejected;
}
async function sync(){if(!session||pending||running||document.hidden||Date.now()<blockedUntil)return;pending=true;try{const {body}=await api('state',{session});for(const key of keys)apply(key,body.buckets[key]);}catch(e){status(e.message);}finally{pending=false;}}
function receipt(key,result){
 const container=$('#receipts');container.querySelector('.empty')?.remove();const row=document.createElement('div');row.className='receipt';
 const left=document.createElement('span'),right=document.createElement('span');left.className=result.body.allowed?'ok':'limited';left.textContent=`${result.status} · ${result.body.allowed?'Admitted':'Limited'}`;
 const name=document.createElement('small');name.textContent=names[key];left.append(name);right.textContent=`${result.body.remaining} tokens left`;
 const timing=document.createElement('small');timing.textContent=result.retry?`Retry-After: ${result.retry}s`:new Date().toLocaleTimeString();right.append(timing);row.append(left,right);container.prepend(row);while(container.children.length>60)container.lastChild.remove();
}
async function run(sequence){
 if(running||!session||Date.now()<blockedUntil)return;running=true;buttons();status(`Sending ${sequence.length} real request${sequence.length===1?'':'s'}…`);
 let accepted=0,rejected=0,errors=0,errorMessage='';
 await Promise.all(sequence.map(async key=>{try{const r=await api('request',{session,key});apply(key,r.body);receipt(key,r);if(r.body.allowed)accepted++;else rejected++;}catch(e){errors++;errorMessage=e.message;}}));
 running=false;buttons();status(errors?`${accepted} admitted · ${rejected} limited · ${errors} unavailable. ${errorMessage}`:`${accepted} admitted · ${rejected} limited. Tokens refill automatically; try again as the buckets recover.`);void sync();
}
async function start(){session=null;buttons();$('#restart').hidden=true;try{const {body}=await api('session',{});session=body.session;sessionStorage.setItem('day2-session',session);states={};await sync();status('Your sandbox is ready. Try a burst, then compare it with the lunch rush.');buttons();}catch(e){status(e.message);$('#restart').hidden=false;}}
$('#single').addEventListener('click',()=>run([$('#key').value]));$('#burst').addEventListener('click',()=>run(Array(10).fill($('#key').value)));
$('#rush').addEventListener('click',()=>run(Array.from({length:6},()=>['scraper','scraper','scraper','free','paid']).flat()));$('#restart').addEventListener('click',()=>start());
setInterval(()=>{for(const key of keys){const s=states[key];if(!s)continue;const tokens=Math.min(s.capacity,s.tokens+Math.max(0,performance.now()-s.received)*s.rate/1000);const card=cards.get(key);card.querySelector('.water').style.height=`${100*tokens/s.capacity}%`;card.querySelector('.token-label').textContent=tokens.toFixed(1);}buttons();},250);
setInterval(()=>void sync(),5000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)void sync();});window.addEventListener('focus',()=>void sync());
if(session){sync().then(()=>{buttons();if(session)status('Your sandbox is ready. Send traffic to see the limiter in action.');});}else void start();
