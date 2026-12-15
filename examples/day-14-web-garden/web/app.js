import { DEFAULT_CAMERA, position3D, project3D, orbit, zoom } from './graph3d.js';
const $=id=>document.getElementById(id);
const ns='http://www.w3.org/2000/svg';
let camera={...DEFAULT_CAMERA}, drag=null, graphFrame=0;
let run=null,session=null,selected=0,history=[],previewTab='reader',view='map',polling=false,previewSignature='';
try{session=JSON.parse(sessionStorage.getItem('web-garden')||'null');}catch{}
function el(tag,text,className){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(className)n.className=className;return n;}
function svg(tag,attributes={}){const n=document.createElementNS(ns,tag);for(const [k,v]of Object.entries(attributes))n.setAttribute(k,v);return n;}
function error(message){$('error').textContent=message||'';$('error').hidden=!message;}
async function api(path,body){const r=await fetch('/day/14/api/'+path,{method:body?'POST':'GET',signal:AbortSignal.timeout(15000),headers:{...(body?{'Content-Type':'application/json'}:{}),...(session?{'X-Explorer-Key':session.owner}:{})},...(body?{body:JSON.stringify(body)}:{})});const data=await r.json();if(!r.ok)throw Object.assign(new Error(data.title||data.message||'The explorer could not complete that request.'),{status:r.status});return data;}
$('crawl-form').addEventListener('submit',async e=>{e.preventDefault();error('');if(run?.status==='running'){error('Stop this crawl before starting another one.');return;}$('start').disabled=true;try{let url=$('url').value.trim();if(!/^https?:\/\//i.test(url))url='https://'+url;const result=await api('start',{url});session={id:result.id,owner:result.owner};sessionStorage.setItem('web-garden',JSON.stringify(session));run=result.state;selected=0;history=[];previewSignature='';fit();render();}catch(e){error(e.message);}finally{$('start').disabled=run?.status==='running';}});
document.querySelectorAll('[data-example]').forEach(button=>button.addEventListener('click',()=>{$('url').value=button.dataset.example;$('url').focus();}));
async function action(action,extra={}){error('');try{run=await api('action',{id:session.id,action,...extra});render();}catch(e){error(e.message);}}
$('pause').onclick=()=>action(run.paused?'resume':'pause');$('stop').onclick=()=>action('stop');$('prioritize').onclick=()=>action('prioritize',{node:selected});
$('about-button').onclick=()=>$('about').showModal();document.querySelector('#about .close').onclick=()=>$('about').close();
$('about').addEventListener('click',e=>{if(e.target===$('about')&&e.offsetX<0)$('about').close();});
function select(id,back=false){if(selected!==id&&!back)history.push(selected);selected=id;previewSignature='';renderGraph();renderPreview();$('back').disabled=!history.length;}
$('back').onclick=()=>{if(history.length)select(history.pop(),true);};
for(const tab of ['reader','links','details'])$(tab+'-tab').onclick=()=>{previewTab=tab;previewSignature='';renderPreview();};
for(const v of ['map','list'])$(v+'-tab').onclick=()=>{view=v;renderViews();};
function renderViews(){for(const v of ['map','list']){$(v+'-tab').classList.toggle('selected',view===v);$(v+'-tab').setAttribute('aria-pressed',view===v);}$('graph-wrap').hidden=view!=='map';$('list-view').hidden=view!=='list';if(view==='list')renderList();}
const colors={fetched:'#548b67',fetching:'#2e7750',queued:'#b6cdbb',external:'#94a9c6',blocked:'#cba17b',skipped:'#cba17b',limited:'#c5bdab',error:'#c58374',duplicate:'#ad95c2'};
function renderGraph(){
  $('map-empty').hidden=!!run;if(!run)return;
  const points=new Map(run.nodes.map(node=>[node.id,project3D(position3D(node),camera)]));
  const neighbors=new Set([selected]);for(const e of run.edges){if(e.from===selected)neighbors.add(e.to);if(e.to===selected)neighbors.add(e.from);}
  const edges=document.createDocumentFragment(),nodes=document.createDocumentFragment();
  const orderedEdges=[...run.edges].sort((a,b)=>(points.get(a.from).z+points.get(a.to).z)-(points.get(b.from).z+points.get(b.to).z));
  for(const edge of orderedEdges){if(edge.from===edge.to)continue;const a=points.get(edge.from),b=points.get(edge.to);if(!a||!b)continue;
    const connected=edge.from===selected||edge.to===selected;
    const path=svg('path',{d:`M ${a.x} ${a.y} L ${b.x} ${b.y}`,style:`stroke:${connected?'#5a8f71':'#a9bfb0'};stroke-width:${connected?1.7:.75};opacity:${connected?.65:.18}`});edges.append(path);
  }
  const orderedNodes=[...run.nodes].sort((a,b)=>points.get(a.id).z-points.get(b.id).z);
  const labelSet=new Set([selected,0,...orderedNodes.slice(-7).map(n=>n.id)]);
  for(const node of orderedNodes){const p=points.get(node.id),base=node.id===0?27:node.depth===1?17:14;
    const r=Math.max(8,base*p.size),focus=node.id===selected;
    const opacity=focus?1:Math.max(.38,Math.min(1,.72+p.z/650));
    const group=svg('g',{class:`node ${node.status} ${focus?'selected':''}`,transform:`translate(${p.x},${p.y})`,'data-node':node.id,'data-depth':p.z.toFixed(2),tabindex:'0',role:'button','aria-label':`${node.title||node.url}, ${node.status}`,opacity});
    if(focus)group.append(svg('circle',{r:r+7,class:'selection-ring'}));
    group.append(svg('circle',{r,fill:`url(#sphere-${node.status in colors?node.status:'queued'})`}));
    const letter=svg('text',{y:4,class:'node-letter'});letter.textContent=node.id===0?'⌂':node.status==='fetching'?'·':node.status==='blocked'?'×':node.id+1;letter.style.fontSize=node.id===0?'21px':r>15?'12px':'10px';group.append(letter);
    if(labelSet.has(node.id)){
      const label=svg('text',{y:r+19,class:'orbit-label'});let text=node.id===0?run.host:new URL(node.url).pathname.replace(/\/$/,'').split('/').pop()||'Home';
      label.textContent=text.length>25?text.slice(0,23)+'…':text;group.append(label);
    }
    const title=svg('title');title.textContent=node.title+'\n'+node.url+'\n'+node.status;group.append(title);
    group.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select(node.id);}});nodes.append(group);
  }
  $('edges').replaceChildren(edges);$('nodes').replaceChildren(nodes);
  $('graph').setAttribute('data-orbit',`${camera.yaw.toFixed(3)},${camera.pitch.toFixed(3)},${camera.zoom.toFixed(3)}`);
  $('map-caption').textContent=`${run.nodes.length} URLs in 3D · drag to orbit · scroll or pinch to zoom`;
}
function scheduleGraph(){if(graphFrame)return;graphFrame=requestAnimationFrame(()=>{graphFrame=0;renderGraph();});}
// Lit spheres give depth cues without loading a graphics engine or remote assets.
for(const [status,color]of Object.entries(colors)){
  const gradient=svg('radialGradient',{id:'sphere-'+status,cx:'30%',cy:'25%',r:'75%'});
  for(const [offset,fill]of [['0%','#eaf6ee'],['40%',color],['100%',color]])gradient.append(svg('stop',{offset,'stop-color':fill}));
  $('graph').querySelector('defs').append(gradient);
}
function connection(node){const b=el('button',undefined,'page-connection');const text=el('span',undefined,'connection-text');text.append(el('strong',node.title||new URL(node.url).pathname),el('small',node.url));b.append(text,el('span',node.status,'tag'));b.onclick=()=>select(node.id);return b;}
function renderList(){const list=$('list-view');list.replaceChildren();if(!run){list.append(el('p','Discovered pages will appear here.','muted'));return;}for(const n of run.nodes)list.append(connection(n));}
function renderPreview(){
  if(!run)return;const node=run.nodes.find(n=>n.id===selected)||run.nodes[0];selected=node.id;
  const connections=run.edges.filter(e=>e.from===node.id).map(e=>run.nodes[e.to]);
  const signature=[node.id,node.status,node.reason,node.fetchedAt,run.nodes.length,connections.map(n=>n.status).join(','),run.status,run.paused,run.rulesChecked,previewTab].join('|');if(signature===previewSignature)return;const previousScroll=previewSignature.startsWith(node.id+'|')&&previewSignature.endsWith('|'+previewTab)?$('preview').scrollTop:0;previewSignature=signature;
  $('page-number').textContent=`PAGE ${node.id+1} OF ${run.nodes.length}`;$('preview-address').textContent=node.finalUrl||node.url;$('preview-address').title=node.finalUrl||node.url;$('open-original').hidden=false;$('open-original').href=node.finalUrl||node.url;$('link-count').textContent=connections.length;$('prioritize').hidden=node.status!=='queued'||run.status!=='running'||!run.rulesChecked||run.paused;$('back').disabled=!history.length;
  for(const tab of ['reader','links','details']){$(tab+'-tab').classList.toggle('selected',previewTab===tab);$(tab+'-tab').setAttribute('aria-pressed',previewTab===tab);}
  const content=$('preview');content.replaceChildren();content.scrollTop=0;
  if(previewTab==='links'){if(!connections.length)content.append(el('p',node.status==='queued'?'Connections appear after this page is fetched.':'No followable connections found on this page.','muted'));for(const n of connections)content.append(connection(n));content.scrollTop=previousScroll;return;}
  if(previewTab==='details'){const list=el('dl',undefined,'details');for(const [label,value]of [['Source URL',node.url],['Final URL',node.finalUrl||'Not fetched'],['Crawl status',node.status],['Decision',node.reason||'Within the crawl scope'],['HTTP response',node.httpStatus||'—'],['Fetch time',node.ms?node.ms+' ms':'—'],['Downloaded',node.bytes?formatBytes(node.bytes):'—'],['Link depth',node.depth],['Fetched at',node.fetchedAt?new Date(node.fetchedAt).toLocaleTimeString():'—']])list.append(el('dt',label),el('dd',String(value)));content.append(list);content.scrollTop=previousScroll;return;}
  const article=el('article',undefined,'reader');article.append(el('p',new URL(node.url).hostname+' / '+node.status,'reader-meta'));
  if(node.blocks?.length){if(!node.blocks.some(b=>b.tag==='h1'))article.append(el('h1',node.title));if(node.reason)article.append(el('p',node.reason,'notice'));for(const block of node.blocks)article.append(el(['h1','h2','h3','p','li','pre','blockquote'].includes(block.tag)?block.tag:'p',block.text));}
  else {article.append(el('h1',node.title||new URL(node.url).pathname));const explanations={queued:run.status!=='running'?'This exploration has ended. Start another exploration to fetch this page.':run.paused?'Exploration is paused. Choose Resume above to continue fetching pages.':!run.rulesChecked?'Checking this website’s crawl rules. Your first page will load automatically—no extra click needed.':'This page will load automatically as the exploration continues. You can choose Explore next to move it ahead of other pages.',fetching:'Fetching this page now. Its reading view will appear shortly.',external:'This connection leads to another website. We show where it goes, but keep the crawl on the hostname you chose.',limited:'This page was discovered but falls outside the current crawl allowance.',blocked:'This page could not be fetched under the site’s access rules.',error:'The request did not complete.',skipped:'This link does not point to a supported HTML page.',fetched:'The response contained little readable HTML. This site may build its content with JavaScript.',duplicate:'This page has the same content as another page.'};article.append(el('p',node.noindex?'The site requested no indexing. Page content is not retained.':node.reason||explanations[node.status]||'No preview is available.','notice'));}
  if(connections.length){const heading=el('h3','Continue exploring');article.append(heading);connections.slice(0,8).forEach(n=>article.append(connection(n)));}
  content.append(article);content.scrollTop=previousScroll;
}
function formatBytes(n){return n>=1000000?(n/1000000).toFixed(1)+' MB':Math.ceil(n/1000)+' KB';}
function renderSearch(){const target=$('search-results');if(!run)return;const q=$('search').value.trim().toLowerCase();const pages=run.nodes.filter(n=>n.text&&!n.noindex&&(!q||(n.title+' '+n.text).toLowerCase().includes(q)));$('search-count').textContent=`${pages.length} ${q?'MATCHES':'SEARCHABLE PAGES'}`;target.replaceChildren();if(!pages.length){target.append(el('p',q?'No pages match that search yet.':'Fetched page text will appear here.','muted'));return;}for(const n of pages.slice(0,12)){const button=el('button',undefined,'search-result');let offset=q?Math.max(0,n.text.toLowerCase().indexOf(q)-45):0;button.append(el('strong',n.title),el('p',(offset?'…':'')+n.text.slice(offset,offset+150)+'…'));button.onclick=()=>{select(n.id);$('preview').scrollIntoView({behavior:'smooth',block:'nearest'});};target.append(button);}}
$('search').oninput=renderSearch;
function render(){if(!run)return;$('site-name').textContent=run.host;$('status-pill').textContent=run.status==='running'?(run.paused?'Paused':!run.rulesChecked?'Checking site rules':run.pages===0?'Loading first page':'Exploring'):run.status==='blocked'?'Site unavailable':'Exploration complete';document.querySelector('.workspace').classList.toggle('running',run.status==='running'&&!run.paused);$('pause').disabled=run.status!=='running';$('pause').textContent=run.paused?'Resume':'Pause';$('stop').disabled=run.status!=='running';$('start').disabled=run.status==='running';$('export').disabled=false;$('m-pages').replaceChildren(document.createTextNode(run.pages+' '),el('small','/ 25'));$('m-links').textContent=run.edges.length;$('m-bytes').textContent=formatBytes(run.bytes);$('run-label').textContent=run.status==='running'?'EXPLORATION IN PROGRESS':'YOUR EXPLORATION';$('run-reason').textContent=run.paused?'Paused — choose Resume to continue.':run.reason;
  renderGraph();renderViews();renderPreview();renderSearch();const notes=$('activity');notes.replaceChildren();for(const event of run.events){const row=el('div',undefined,'event');row.append(el('time',new Date(event.at).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit',second:'2-digit'})),el('span',event.message));notes.append(row);}
}
async function poll(){if(!session||polling)return;polling=true;try{const current=session.id;const result=await api('state/'+current);if(session?.id!==current)return;if(!run||result.revision!==run.revision){run=result;render();}}catch(e){if(e.status===403||e.status===410){sessionStorage.removeItem('web-garden');session=null;}error(e.message);}finally{polling=false;}}
setInterval(()=>{if(!document.hidden&&(!run||run.status==='running'))poll();},1000);poll();
function fit(){camera={...DEFAULT_CAMERA};renderGraph();}
$('fit').onclick=fit;
$('zoom-in').onclick=()=>{camera=zoom(camera,1.2);renderGraph();};
$('zoom-out').onclick=()=>{camera=zoom(camera,1/1.2);renderGraph();};
for(const [id,dx,dy]of [['orbit-left',-40,0],['orbit-right',40,0],['orbit-up',0,-30],['orbit-down',0,30]])$(id).onclick=()=>{camera=orbit(camera,dx,dy);renderGraph();};
const pointers=new Map();let pinch=null;
$('graph').addEventListener('wheel',e=>{if(!run)return;e.preventDefault();camera=zoom(camera,Math.exp(-e.deltaY*.0015));scheduleGraph();},{passive:false});
$('graph').addEventListener('pointerdown',e=>{
  if(!run||e.button>0)return;e.preventDefault();
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});$('graph').setPointerCapture(e.pointerId);
  if(pointers.size===2){const [a,b]=[...pointers.values()];pinch=Math.hypot(a.x-b.x,a.y-b.y);if(drag)drag.moved=true;return;}
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,node:e.target.closest('[data-node]')?.dataset.node,moved:false};$('graph').classList.add('dragging');
});
$('graph').addEventListener('pointermove',e=>{
  if(!pointers.has(e.pointerId))return;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(pointers.size===2){const [a,b]=[...pointers.values()],distance=Math.hypot(a.x-b.x,a.y-b.y);if(pinch>0)camera=zoom(camera,distance/pinch);pinch=distance;scheduleGraph();return;}
  if(!drag||drag.id!==e.pointerId)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(Math.hypot(e.clientX-drag.startX,e.clientY-drag.startY)>5)drag.moved=true;
  if(drag.moved){camera=orbit(camera,dx,dy);scheduleGraph();}drag.x=e.clientX;drag.y=e.clientY;
});
function releasePointer(e,cancelled=false){
  pointers.delete(e.pointerId);if(pointers.size<2)pinch=null;
  if(drag?.id===e.pointerId){const chosen=drag.node,clicked=!drag.moved&&!cancelled;drag=null;if(clicked&&chosen!==undefined)select(Number(chosen));}
  if(!pointers.size){drag=null;$('graph').classList.remove('dragging');}
}
$('graph').addEventListener('pointerup',e=>releasePointer(e));
$('graph').addEventListener('pointercancel',e=>releasePointer(e,true));
$('graph').addEventListener('lostpointercapture',e=>{if(pointers.has(e.pointerId))releasePointer(e,true);});
$('graph').addEventListener('keydown',e=>{
  const movement={ArrowLeft:[-25,0],ArrowRight:[25,0],ArrowUp:[0,-25],ArrowDown:[0,25]}[e.key];
  if(movement){e.preventDefault();camera=orbit(camera,...movement);renderGraph();}
  else if(e.key==='Home'){e.preventDefault();fit();}
});
$('export').onclick=()=>{if(!run)return;const data={site:run.url,createdAt:run.createdAt,status:run.status,limits:run.limits,nodes:run.nodes.map(({blocks,text,...n})=>n),edges:run.edges};const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});const url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download='web-garden-'+run.host+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
