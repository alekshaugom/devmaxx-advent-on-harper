const $=s=>document.querySelector(s),keys=['free','paid','scraper'];
let liveSocket,reconnectTimer,mixed=false;
let session=sessionStorage.getItem('day2-session'),states={},running=false,pending=false,blockedUntil=0;
const names={free:'Everyday client',paid:'Paying customer',scraper:'Busy scraper'};
const cards=new Map();
for(const key of keys){
 const card=document.createElement('article');card.className='bucket-card';
 card.innerHTML=`<h2>${names[key]}</h2><p>${key==='paid'?'10 tokens · refills 2 / second':'5 tokens · refills 1 / second'}</p><div class="vessel"><div class="water"></div><span class="token-label">—</span></div><div class="bucket-counts"><span><strong class="accepted">0</strong>ADMITTED</span><span><strong class="rejected">0</strong>LIMITED</span></div>`;
 $('#buckets').append(card);cards.set(key,card);
}
function status(message){$('#status').textContent=message;}
function buttons(){for(const id of ['single','burst','rush','configure','key','capacity','rate'])$('#'+id).disabled=!session||running||Date.now()<blockedUntil;}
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
 const old=states[key];if(old&&((s.revision||0)<(old.revision||0)||((s.revision||0)===(old.revision||0)&&(s.accepted+s.rejected)<(old.accepted+old.rejected))))return;
 states[key]={...s,received:performance.now()};const card=cards.get(key);card.querySelector('.accepted').textContent=s.accepted;card.querySelector('.rejected').textContent=s.rejected;card.querySelector('p').textContent=`${s.capacity} tokens · refills ${s.rate} / second`;if(key===$('#key').value)explain();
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
 mixed=new Set(sequence).size>1;$('#flow-client').textContent=mixed?'Lunch rush · three independent keys':names[$('#key').value];$('#ring-caption').textContent=mixed?'KEYS':'TOKENS';if(mixed)$('#ring-tokens').textContent='3';preview([]);let cursor=0;
 await Promise.all(Array.from({length:Math.min(20,sequence.length)},async()=>{while(cursor<sequence.length){const ordinal=cursor,key=sequence[cursor++],dot=particle();dot.dataset.index=ordinal;await travel(dot,0);try{const r=await api('request',{session,key});apply(key,r.body);receipt(key,r);if(r.body.allowed)accepted++;else rejected++;await travel(dot,r.body.allowed?1:2);}catch(e){errors++;errorMessage=e.message;await travel(dot,3);}finally{dot.setAttribute('opacity','.8');dot.setAttribute('r','4');}}}));
 running=false;buttons();status(errors?`${accepted} admitted · ${rejected} limited · ${errors} unavailable. ${errorMessage}`:`${accepted} admitted · ${rejected} limited. Tokens refill automatically; try again as the buckets recover.`);mixed=false;$('#ring-caption').textContent='TOKENS';$('#flow-client').textContent=names[$('#key').value];void sync();
}
async function start(){session=null;buttons();$('#restart').hidden=true;try{const {body}=await api('session',{});session=body.session;sessionStorage.setItem('day2-session',session);states={};await sync();connectAlerts();status('Your sandbox is ready. Try a burst, then compare it with the lunch rush.');buttons();}catch(e){status(e.message);$('#restart').hidden=false;}}
$('#single').addEventListener('click',()=>run([$('#key').value]));$('#burst').addEventListener('click',()=>run(Array(Number($('#volume').value)).fill($('#key').value)));
$('#rush').addEventListener('click',()=>run(Array.from({length:6},()=>['scraper','scraper','scraper','free','paid']).flat()));$('#restart').addEventListener('click',()=>start());
setInterval(()=>{for(const key of keys){const s=states[key];if(!s)continue;const tokens=Math.min(s.capacity,s.tokens+Math.max(0,performance.now()-s.received)*s.rate/1000);const card=cards.get(key);card.querySelector('.water').style.height=`${100*tokens/s.capacity}%`;card.querySelector('.token-label').textContent=tokens.toFixed(1);if(!mixed&&key===$('#key').value)$('#ring-tokens').textContent=tokens.toFixed(1);}buttons();},250);
setInterval(()=>void sync(),5000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)void sync();});window.addEventListener('focus',()=>void sync());
if(session){sync().then(()=>{buttons();if(session){selectKey();connectAlerts();}if(session)status('Your sandbox is ready. Send traffic to see the limiter in action.');});}else void start();

function explain(){const key=$('#key').value,s=states[key];if(!s)return;$('#policy-note').textContent=`${names[key]} can spend up to ${s.capacity} saved tokens in a burst, then earns ${s.rate} new token${s.rate===1?'':'s'} each second. An empty bucket takes ${Math.ceil(s.capacity/s.rate)} seconds to fill. Applying settings refills only this bucket; totals stay intact.`;}
function selectKey(){const key=$('#key').value,s=states[key];$('#flow-client').textContent=names[key];for(const [k,c]of cards)c.classList.toggle('selected',k===key);if(s){$('#capacity').value=s.capacity;$('#rate').value=s.rate;}labels();explain();preview();}
function labels(){$('#capacity-value').textContent=$('#capacity').value+' tokens';$('#rate-value').textContent=$('#rate').value+' / second';$('#burst-value').textContent=$('#volume').value;$('#burst').textContent='Burst of '+$('#volume').value;}
$('#key').addEventListener('change',selectKey);for(const id of ['capacity','rate','volume'])$('#'+id).addEventListener('input',()=>{labels();if(!running)preview();});
$('#configure').addEventListener('click',async()=>{if(running||!session)return;running=true;buttons();try{const key=$('#key').value,{body}=await api('configure',{session,key,capacity:Number($('#capacity').value),rate:Number($('#rate').value)});apply(key,body);status('Settings applied. This bucket is full and ready for your next burst.');}catch(e){status(e.message);}finally{running=false;buttons();selectKey();}});
function particle(){const dot=document.createElementNS('http://www.w3.org/2000/svg','circle');dot.setAttribute('r','6');dot.setAttribute('fill','#66ffcc');dot.setAttribute('cx','90');dot.setAttribute('cy','125');$('#particles').append(dot);return dot;}
function preview(items){if(running&&items===undefined)return;$('#particles').replaceChildren();const n=items?items.length:Math.min(100,Number($('#volume').value));for(let i=0;i<n;i++){const dot=particle();dot.setAttribute('cx',55+(i%10)*16);dot.setAttribute('cy',65+Math.floor(i/10)*12);dot.setAttribute('r','4');dot.setAttribute('opacity','.55');}}
function travel(dot,phase){const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;const duration=reduced?0:phase===0?420:650;dot.setAttribute('fill',phase===2?'#f399bb':phase===3?'#f6cf7c':'#66ffcc');const lane=(Number(dot.dataset.lane)||Math.random()*36-18);dot.dataset.lane=lane;return new Promise(resolve=>{const start=performance.now();function frame(now){const t=duration?Math.min(1,(now-start)/duration):1;let x,y;if(phase===0){x=100+330*t;y=125+lane;}else if(phase===1){x=430+(340+(Number(dot.dataset.index)%12)*12)*t;y=125+lane*(1-t)+(Math.floor(Number(dot.dataset.index)/12)*12-30)*t;}else{x=430+(65+(Number(dot.dataset.index)%16)*10-430)*t;y=125+lane*(1-t)+(55+Math.floor(Number(dot.dataset.index)/16)*9)*Math.sin(t*Math.PI/2);}dot.setAttribute('cx',x);dot.setAttribute('cy',y);dot.setAttribute('opacity',phase===0?'1':String(1-t*.7));if(t<1)requestAnimationFrame(frame);else resolve();}requestAnimationFrame(frame);});}
function connectAlerts(){clearTimeout(reconnectTimer);if(liveSocket){liveSocket.onclose=null;liveSocket.close();}if(!session||document.hidden)return;const socket=liveSocket=new WebSocket(location.origin.replace(/^http/,'ws')+'/day/2/api/alerts');$('#alert-connection').textContent='Connecting live alerts…';socket.onopen=()=>socket.send(JSON.stringify({session}));socket.onmessage=event=>{let m;try{m=JSON.parse(event.data);}catch{return;}if(m.ready){$('#alert-connection').textContent='Connected to Harper · WebSocket';return;}if(m.type==='pressure'&&names[m.key]){$('#alerts').textContent=`${new Date(m.at).toLocaleTimeString()} · ${names[m.key]} crossed ${m.threshold} denials within ${m.windowSeconds}s. Harper recorded pressure on this key. Other clients keep their own allowance.`;$('.alert-console').classList.add('signaled');}};socket.onerror=()=>{$('#alert-connection').textContent='Live alerts temporarily unavailable. Requests still work.';};socket.onclose=()=>{if(liveSocket!==socket)return;$('#alert-connection').textContent='Reconnecting live alerts…';reconnectTimer=setTimeout(connectAlerts,3000);};}
document.addEventListener('visibilitychange',()=>{if(document.hidden){clearTimeout(reconnectTimer);if(liveSocket){liveSocket.onclose=null;liveSocket.close();}}else connectAlerts();});
selectKey();
