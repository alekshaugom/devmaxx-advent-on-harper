const $=s=>document.querySelector(s),keys=['free','paid','scraper'];
let liveSocket,reconnectTimer,saveTimer,draft=false,saving=false,lastFullPulse=-1000,lastRequestError='';
let session=sessionStorage.getItem('day2-session'),states={},running=false,pending=false,blockedUntil=0;
const names={free:'Everyday client',paid:'Paying customer',scraper:'Busy scraper'};
function status(message){$('#status').textContent=message;}
function buttons(){for(const id of ['burst'])$('#'+id).disabled=!session||running||draft||saving||Date.now()<blockedUntil;for(const el of document.querySelectorAll('.flow-settings input,.flow-settings select,[data-release],[data-capacity],[data-refill],#key,.client-tab,[data-add],#clear'))el.disabled=!session||running||saving||(el.id==='key'&&draft);document.dispatchEvent(new Event('playground:changed'));}
async function api(path,data){
 const unavailableMessage = "The rate limiter is temporarily unavailable. Please try again in a moment.";
 const response=await fetch('/day/2/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(12000),cache:'no-store'}).catch(() => { throw Error(unavailableMessage); });
  if (response.status >= 500 || response.status === 423) throw Object.assign(Error(unavailableMessage), {httpStatus: response.status, kind: "server"});
 let body;try{body=await response.json();}catch{throw Error('The demo could not read the server response. Please try again.');}
 if(response.status===410){session=null;sessionStorage.removeItem('day2-session');$('#restart').hidden=false;buttons();}
 if(!response.ok&&!(path==='request'&&response.status===429&&typeof body.allowed==='boolean')){
  if(response.status===429){blockedUntil=Math.max(blockedUntil,Date.now()+Math.max(1,Number(response.headers.get('Retry-After'))||60)*1000);buttons();}
  const message=body.message||body.detail||body.title||`The demo returned HTTP ${response.status}.`;
  throw Object.assign(Error(message),{httpStatus:response.status,kind:response.status===429?'demo-pause':response.status===410?'expired':'server'});
 }
 return {body,status:response.status,retry:response.headers.get('Retry-After')};
}
function apply(key,s){
 const old=states[key];if(old&&((s.revision||0)<(old.revision||0)||((s.revision||0)===(old.revision||0)&&(s.accepted+s.rejected)<(old.accepted+old.rejected))))return;
 states[key]={...s,received:performance.now()};updateClients();if(key===$('#key').value)explain();
}
async function sync(){if(!session||pending||running||document.hidden||Date.now()<blockedUntil)return;pending=true;try{const {body}=await api('state',{session});for(const key of keys)apply(key,body.buckets[key]);}catch(e){status(e.message);}finally{pending=false;}}
function receipt(key,result){
 const container=$('#receipts');container.querySelector('.empty')?.remove();const row=document.createElement('div');row.className='receipt';
 const left=document.createElement('span'),right=document.createElement('span');left.className=result.body.allowed?'ok':'limited';left.textContent=`${result.status} · ${result.body.allowed?'Admitted':'Limited'}`;
 const name=document.createElement('small');name.textContent=names[key];left.append(name);right.textContent=`${result.body.remaining} tokens left`;
 const timing=document.createElement('small');timing.textContent=result.retry?`Retry-After: ${result.retry}s`:new Date().toLocaleTimeString();right.append(timing);row.append(left,right);container.prepend(row);while(container.children.length>60)container.lastChild.remove();
}

let admittedNodes=[],failedNodes=[],acceptedRun=0,rejectedRun=0,errorsRun=0;
const position=i=>({x:421+(i%10)*17,y:74+Math.floor(i/10)*12});
function move(node,x,y){node.setAttribute('transform',`translate(${x} ${y})`);node.dataset.x=x;node.dataset.y=y;}
function particle(i){const g=document.createElementNS('http://www.w3.org/2000/svg','g');g.innerHTML='<circle class="carried-token" r="6.5" fill="#b3b0bd" opacity="0"/><circle class="request-dot" r="4.5" fill="#66ffcc"/>';move(g,62+(i%10)*20,76+Math.floor(i/10)*18);$('#particles').append(g);return g;}
function tween(node,x,y,duration=550){const sx=Number(node.dataset.x),sy=Number(node.dataset.y),motion=(node.motion||0)+1;node.motion=motion;if(matchMedia('(prefers-reduced-motion: reduce)').matches)duration=0;return new Promise(resolve=>{const start=performance.now();function frame(now){if(node.motion!==motion){resolve();return;}const t=duration?Math.min(1,(now-start)/duration):1,u=t*t*(3-2*t);move(node,sx+(x-sx)*u,sy+(y-sy)*u);if(t<1)requestAnimationFrame(frame);else resolve();}requestAnimationFrame(frame);});}
function preview(){if(running)return;if(!$('#volume').value||!$('#volume').checkValidity()){$('#particles').replaceChildren();$('#queue-label').textContent='NO QUEUE';$('#queue-state').textContent='';$('.queue-zone').classList.remove('is-full');return;}$('#particles').replaceChildren();admittedNodes=[];failedNodes=[];acceptedRun=0;rejectedRun=0;errorsRun=0;lastRequestError='';updateCounts();$('#queue-label').textContent=`${$('#volume').value} QUEUED`;queueFeedback(false);for(let i=0;i<Number($('#volume').value);i++)particle(i);}
function updateCounts(){$('#admitted-count').textContent=acceptedRun;$('#limited-number').textContent=rejectedRun;$('#failure-count').textContent=errorsRun?`${errorsRun} interrupted · see explanation below`:'No token, no entry.';}
async function settleAdmitted(dot){
 const index=admittedNodes.length;admittedNodes.push(dot);
 await tween(dot,744+(index%10)*20,76+Math.floor(index/10)*18,600);
}
const pause=ms=>new Promise(resolve=>setTimeout(resolve,Math.max(0,ms)));
async function run(){
 if(running||draft||saving||!session||Date.now()<blockedUntil)return;
 const key=$('#key').value,n=Number($('#volume').value),pace=$('#release-mode').value==='paced'?Number($('#release-rate').value):0;
 $('#request-error').hidden=true;preview();const queue=Array.from($('#particles').children);running=true;buttons();
 $('#run-count').textContent=`${n} requests · ${pace?pace+'/sec':'all at once'}`;status(`Releasing ${n} requests${pace?' at '+pace+'/sec':''}…`);
 let released=0,errorMessage='',inflight=0,halted=false;const waiting=[],began=performance.now();
 async function acquire(){if(inflight>=20)await new Promise(resolve=>waiting.push(resolve));inflight++;}
 function release(){inflight--;waiting.shift()?.();}
 await Promise.all(queue.map(async(dot,i)=>{
  if(pace)await pause(began+i*1000/pace-performance.now());
  await acquire();if(halted||Date.now()<blockedUntil||!session){release();return;}$('#queue-label').textContent=`${n-++released} QUEUED`;$('#queue-state').textContent=n===released?'Released':'Releasing';
  const approach=tween(dot,325+(i%3)*12,91+Math.floor(i%6/3)*24,450);
  let result,problem;try{result=await api('request',{session,key});receipt(key,result);apply(key,result.body);}catch(e){problem=e;halted=true;showRequestError(e);errorReceipt(e);}finally{release();}
  await approach;
  if(problem){errorsRun++;errorMessage=problem.message;dot.querySelector('.request-dot').setAttribute('fill','#f6cf7c');updateCounts();await tween(dot,395+((errorsRun+rejectedRun-1)%12)*19,262);}
  else if(result.body.allowed){const spot=position(Math.min(result.body.capacity-1,result.body.remaining));await tween(dot,spot.x,spot.y,250);dot.querySelector('.carried-token').setAttribute('opacity','1');acceptedRun++;updateCounts();await settleAdmitted(dot);return;}
  else{dot.querySelector('.request-dot').setAttribute('fill','#f399bb');const index=rejectedRun+errorsRun;rejectedRun++;updateCounts();await tween(dot,395+(index%12)*19,246+(Math.floor(index/12)%2)*16,600);}
  failedNodes.push(dot);if(failedNodes.length>24)failedNodes.shift().remove();
 }));
 running=false;$('#queue-state').textContent=halted?'Paused':'Released';buttons();status(`${acceptedRun} admitted · ${rejectedRun} limited${errorsRun?` · ${errorsRun} interrupted · ${n-released} not sent.`:'.'}`);void sync();
}
async function start(){session=null;buttons();$('#restart').hidden=true;try{const {body}=await api('session',{});session=body.session;sessionStorage.setItem('day2-session',session);states={};await sync();selectKey();connectAlerts();status('Queue ready. Release it to see the limit in action.');buttons();}catch(e){status(e.message);$('#restart').hidden=false;}}
function explain(){const s=states[$('#key').value];if(!s)return;const capacity=draft?Number($('#capacity').value):s.capacity,rate=draft?Number($('#rate').value):s.rate;$('#policy-note').textContent=`${names[$('#key').value]} holds ${capacity} tokens and refills ${rate} per second. One admitted request spends one token. No token available? The request drops into failures.`;}
function selectKey(){const key=$('#key').value,s=states[key];if(s){$('#capacity').value=s.capacity;$('#rate').value=s.rate;}updateClients();labels();explain();preview();drawReserve(Number($('#capacity').value),s?.tokens??Number($('#capacity').value));document.dispatchEvent(new Event('playground:changed'));}
function labels(){updateRefill();$('#burst').textContent='Release queue';$('#run-count').textContent=`${$('#volume').value} requests · ${$('#capacity').value} token capacity`;}
function changeControl(){
 clearTimeout(saveTimer);saveTimer=null;
 const volume=$('#volume'),badQueue=!volume.value||!volume.checkValidity();
 volume.setAttribute('aria-invalid',String(badQueue));$('#queue-error').textContent=badQueue?'Enter 1–100 whole requests. This queue has not been created.':'';
 if(badQueue){status('Choose a queue size from 1 to 100.');$('#run-count').textContent='No requests queued';$('#particles').replaceChildren();admittedNodes=[];failedNodes=[];acceptedRun=rejectedRun=errorsRun=0;lastRequestError='';updateCounts();$('#queue-label').textContent='NO QUEUE';$('#queue-state').textContent='';$('.queue-zone').classList.remove('is-full');}
 const fields=['capacity','rate','volume',...($('#release-mode').value==='paced'?['release-rate']:[])];
 const invalid=fields.map(id=>$('#'+id)).find(input=>!input.checkValidity()||!input.value);
 if(invalid){if(invalid.id!=='volume')status(`Enter a whole number from ${invalid.min} to ${invalid.max} for ${invalid.getAttribute('aria-label')||invalid.id}.`);draft=true;buttons();return;}
 labels();preview();status('Queue ready. Release it to see the limit in action.');const current=states[$('#key').value];draft=!current||Number($('#capacity').value)!==current.capacity||Number($('#rate').value)!==current.rate;explain();
 if(draft){drawReserve(Number($('#capacity').value),Number($('#capacity').value));$('#settings-status').textContent='Saving settings…';saveTimer=setTimeout(saveSettings,450);}else $('#settings-status').textContent='Ready';buttons();
}
async function saveSettings(){saveTimer=null;saving=true;buttons();try{const {body}=await api('configure',{session,key:$('#key').value,capacity:Number($('#capacity').value),rate:Number($('#rate').value)});draft=false;apply($('#key').value,body);$('#settings-status').textContent='Saved';}catch(e){draft=false;status(e.message);$('#settings-status').textContent='Not saved · previous limits restored';selectKey();}finally{saving=false;buttons();}}
function drawReserve(capacity,tokens){const group=$('#token-reserve');if(group.dataset.capacity!==String(capacity)){group.replaceChildren();for(let i=0;i<capacity;i++){const dot=document.createElementNS('http://www.w3.org/2000/svg','circle'),p=position(i);dot.setAttribute('cx',p.x);dot.setAttribute('cy',p.y);dot.setAttribute('r','6.5');dot.setAttribute('class','capacity-token');group.append(dot);}group.dataset.capacity=capacity;}Array.from(group.children).forEach((dot,i)=>{const filled=i<Math.floor(tokens);if(filled&&dot.dataset.filled==='false'&&!matchMedia('(prefers-reduced-motion: reduce)').matches)dot.animate([{opacity:1,stroke:'#83ebc0'},{opacity:.75,stroke:'#c4c1cc'}],{duration:300});dot.dataset.filled=String(filled);dot.setAttribute('fill',i<Math.floor(tokens)?'#a4a1af':'transparent');dot.setAttribute('stroke',i<Math.floor(tokens)?'#c4c1cc':'#51405e');dot.setAttribute('opacity',i<Math.floor(tokens)?'.75':'.4');});$('#available-note').textContent=`${Math.floor(tokens)} / ${capacity} available`;}
$('#burst').addEventListener('click',run);$('#restart').addEventListener('click',start);$('#key').addEventListener('change',selectKey);for(const id of ['capacity','rate','volume'])$('#'+id).addEventListener('input',changeControl);
setInterval(()=>{const key=$('#key').value,s=states[key];if(s&&!draft){const tokens=Math.min(s.capacity,s.tokens+Math.max(0,performance.now()-s.received)*s.rate/1000);drawReserve(s.capacity,tokens);}updateClients();buttons();},100);
setInterval(()=>void sync(),5000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)void sync();});window.addEventListener('focus',()=>void sync());
if(session){sync().then(()=>{buttons();if(session){selectKey();connectAlerts();status('Queue ready. Release it to see the limit in action.');}});}else void start();
function connectAlerts(){clearTimeout(reconnectTimer);if(liveSocket){liveSocket.onclose=null;liveSocket.close();}if(!session||document.hidden)return;const socket=liveSocket=new WebSocket(location.origin.replace(/^http/,'ws')+'/day/2/api/alerts');$('#alert-connection').textContent='Connecting live alerts…';socket.onopen=()=>socket.send(JSON.stringify({session}));socket.onmessage=event=>{let m;try{m=JSON.parse(event.data);}catch{return;}if(m.ready){$('#alert-connection').textContent='Connected to Harper · WebSocket';return;}if(m.type==='pressure'&&names[m.key]){$('#alerts').textContent=`${new Date(m.at).toLocaleTimeString()} · ${names[m.key]} crossed ${m.threshold} denials within ${m.windowSeconds}s. Harper recorded pressure on this key. Other clients keep their own allowance.`;$('.alert-console').classList.add('signaled');}};socket.onerror=()=>{$('#alert-connection').textContent='Live alerts temporarily unavailable. Requests still work.';};socket.onclose=()=>{if(liveSocket!==socket)return;$('#alert-connection').textContent='Reconnecting live alerts…';reconnectTimer=setTimeout(connectAlerts,3000);};}
document.addEventListener('visibilitychange',()=>{if(document.hidden){clearTimeout(reconnectTimer);if(liveSocket){liveSocket.onclose=null;liveSocket.close();}}else connectAlerts();});

selectKey();

function updateClients(){for(const key of keys){const s=states[key],button=document.querySelector(`[data-client="${key}"]`);if(!button)continue;const available=s?Math.floor(Math.min(s.capacity,s.tokens+Math.max(0,performance.now()-s.received)*s.rate/1000)):0;button.classList.toggle('selected',key===$('#key').value);button.setAttribute('aria-pressed',String(key===$('#key').value));button.querySelector('small').textContent=s?`${available}/${s.capacity} tokens · ${s.accepted} admitted · ${s.rejected} limited`:'Starting…';button.querySelector('i').style.width=s?`${available/s.capacity*100}%`:'0';}const s=states[$('#key').value];$('#client-total').textContent=s?`${s.accepted} admitted · ${s.rejected} limited this session`:'';}
for(const button of document.querySelectorAll('.client-tab'))button.addEventListener('click',()=>{if(running||draft||saving)return;$('#key').value=button.dataset.client;selectKey();});

for(const button of document.querySelectorAll('[data-add]'))button.addEventListener('click',()=>addRequests(Number(button.dataset.add)));
$('#clear').addEventListener('click',()=>{if(running)return;changeControl();});
let holdTimer,repeatTimer,held=false;
function addOne(){addRequests(1);}
$('.queue-zone').addEventListener('pointerdown',()=>{held=false;holdTimer=setTimeout(()=>{held=true;repeatTimer=setInterval(addOne,90);},300);});
function stopHold(){clearTimeout(holdTimer);clearInterval(repeatTimer);}
window.addEventListener('pointerup',stopHold);window.addEventListener('pointercancel',stopHold);window.addEventListener('blur',stopHold);
$('.queue-zone').addEventListener('click',()=>{if(!held)addOne();held=false;});
$('#particles').addEventListener('click',event=>{if(running||saving||acceptedRun||rejectedRun||errorsRun||!event.target.closest('.request-dot'))return;$('#volume').value=Math.max(1,Number($('#volume').value)-1);changeControl();});

function queueFeedback(pulse){const full=Number($('#volume').value)>=100;$('#queue-state').textContent=full?'Full':'Click or hold to add';$('.queue-zone').classList.toggle('is-full',full);if(full&&pulse&&performance.now()-lastFullPulse>550&&!matchMedia('(prefers-reduced-motion: reduce)').matches){lastFullPulse=performance.now();$('.queue-zone').animate([{stroke:'#83ebc0',fill:'#83ebc029'},{stroke:'#4a4058',fill:'#272331'}],{duration:550});$('#queue-state').animate([{opacity:1},{opacity:.35},{opacity:1}],{duration:450});}}
function addRequests(amount){if(running||saving)return;const next=Number($('#volume').value)+amount;$('#volume').value=Math.min(100,next);changeControl();queueFeedback(next>=100);}

function releaseChoice(value){$('#release-mode').value=value==='all'?'all':'paced';if(value!=='all')$('#release-rate').value=value;updateRelease();changeControl();}
function updateRelease(){const mode=$('#release-mode').value,rate=Number($('#release-rate').value);for(const button of document.querySelectorAll('[data-release]'))button.setAttribute('aria-pressed',String(mode==='all'?button.dataset.release==='all':Number(button.dataset.release)===rate));$('#release-caption').textContent=mode==='all'?'One burst':`${rate} spaced over 1 sec`;$('#release-preview').setAttribute('aria-label',mode==='all'?'Requests released together in a single burst':`${rate} requests evenly spaced per second`);const group=$('#release-dots');group.replaceChildren();const count=mode==='all'?12:Math.min(50,Math.max(1,rate||1));for(let i=0;i<count;i++){const dot=document.createElementNS('http://www.w3.org/2000/svg','circle');dot.setAttribute('r',mode==='all'?2.7:Math.min(3,80/count));dot.setAttribute('fill','#83ebc0');group.append(dot);}}
for(const button of document.querySelectorAll('[data-release]'))button.addEventListener('click',()=>releaseChoice(button.dataset.release));
$('#release-rate').addEventListener('input',()=>{$('#release-mode').value='paced';updateRelease();changeControl();});
let ringTurns=0,lastRingTime=performance.now(),lastBloom=-1;
function animateIndicators(now){const elapsed=Math.min(100,now-lastRingTime);lastRingTime=now;const rate=Math.max(1,Math.min(20,Number($('#rate').value)||1)),reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;ringTurns+=elapsed*rate/1000;
 const state=states[$('#key').value],tokens=state?Math.min(state.capacity,state.tokens+Math.max(0,now-state.received)*state.rate/1000):0;
 if(!reduced)$('.refill-tick').style.transform=`rotate(${ringTurns%1*360}deg)`;
 if(Math.floor(ringTurns)!==lastBloom){lastBloom=Math.floor(ringTurns);if(state&&tokens<state.capacity&&!draft&&!reduced)$('.refill-dot').animate([{opacity:1,transform:'scale(1)'},{opacity:0,transform:'scale(.5)'}],{duration:Math.min(200,1000/rate)});}
 const refillPhase=reduced?0:(now%1000)/1000;const refillDots=[...$('#refill-dots').children];for(let i=0;i<refillDots.length;i++)refillDots[i].setAttribute('cx',8+((i/refillDots.length+refillPhase)%1)*224);
 const phase=reduced?0:(now%1000)/1000,all=$('#release-mode').value==='all';const dots=[...$('#release-dots').children];for(let i=0;i<dots.length;i++){dots[i].setAttribute('cx',all?12+(phase*190)+(i%4)*6:8+((i/dots.length+phase)%1)*224);dots[i].setAttribute('cy',all?15+Math.floor(i/4)*6:21);}
 requestAnimationFrame(animateIndicators);
}
updateRelease();requestAnimationFrame(animateIndicators);

function updateRefill(){const rate=Math.max(1,Math.min(20,Number($('#rate').value)||1));for(const button of document.querySelectorAll('[data-refill]'))button.setAttribute('aria-pressed',String(Number(button.dataset.refill)===rate));$('#refill-preview').setAttribute('aria-label',`${rate} refill tokens per second`);const group=$('#refill-dots');if(group.children.length!==rate){group.replaceChildren();for(let i=0;i<rate;i++){const dot=document.createElementNS('http://www.w3.org/2000/svg','circle');dot.setAttribute('r','3');dot.setAttribute('cy','21');dot.setAttribute('fill','#a4a1af');dot.setAttribute('stroke','#c4c1cc');group.append(dot);}}}
for(const button of document.querySelectorAll('[data-capacity]'))button.addEventListener('click',()=>{if(running||saving)return;$('#capacity').value=Math.max(1,Math.min(100,(Number($('#capacity').value)||0)+Number(button.dataset.capacity)));changeControl();});
for(const button of document.querySelectorAll('[data-refill]'))button.addEventListener('click',()=>{if(running||saving)return;$('#rate').value=button.dataset.refill;changeControl();});

function showRequestError(error){
 lastRequestError=error.httpStatus?error.message:error.name==='TimeoutError'?'The request timed out. Its outcome is unknown; check receipts before retrying.':'A network request failed. Check your connection and try again; the request outcome may be unknown.';
 $('#request-error').hidden=false;$('#request-error strong').textContent=error.kind==='demo-pause'?'Demo safeguard paused this run':'Run interrupted';$('#request-error-reason').textContent=(error.kind==='demo-pause'?'This public demo has separate safeguards to keep it available for everyone. ':'')+lastRequestError;updateCooldown();
}
function errorReceipt(error){const row=document.createElement('div');row.className='receipt interrupted';row.textContent=`${error.httpStatus?'HTTP '+error.httpStatus:'Connection error'} · ${lastRequestError}`;$('#receipts').querySelector('.empty')?.remove();$('#receipts').prepend(row);while($('#receipts').children.length>60)$('#receipts').lastChild.remove();}
function updateCooldown(){const left=Math.max(0,Math.ceil((blockedUntil-Date.now())/1000));if(left){$('#request-error-retry').textContent=`Try again in ${left}s · ${new Date(blockedUntil).toLocaleTimeString()}. This is the demo guard, not your token allowance.`;$('#burst').textContent=`Wait ${left}s`;}else{if(!$('#request-error').hidden)$('#request-error-retry').textContent=session?'You can try another run. Unsent requests were not counted as failures.':'Start a new sandbox to continue.';$('#burst').textContent='Release queue';}}
setInterval(updateCooldown,250);
