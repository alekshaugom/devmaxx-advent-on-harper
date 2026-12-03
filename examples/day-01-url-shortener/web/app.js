async function requestJSON(path, options = {}) {
  try {
    const response = await fetch(path, { ...options, signal: AbortSignal.timeout(12000) });
    const data = await response.json();
    if (!response.ok) {
      const error = new Error(data.message || data.title || `Request failed (${response.status}).`);
      if (response.status === 429) {
        const retryAt = Date.now() + Math.max(60, Number(response.headers.get('retry-after')) || 60) * 1000;
        if (options.method === 'POST') submissionCooldownUntil = retryAt; else cooldownUntil = retryAt;
        error.message += ` Next check: ${new Date(retryAt).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',second:'2-digit'})}.`;
      }
      throw error;
    }
    return data;
  } catch (error) {
    if (error.name === 'TimeoutError' || error.name === 'AbortError') throw new Error('The request timed out. Check the links below before trying again—it may have completed.');
    throw error;
  }
}
const $ = id => document.getElementById(id);
let refreshing = false, submitting = false, pending = false, timer, lastRefresh = 0, cooldownUntil = 0, submissionCooldownUntil = 0;
let campaignLinks=[],campaignPage=0;
const campaignPageSize=20;
const liveTotals = new Map();
let totalsSocket, totalsRetry, totalsPending=false, totalsAgain=false, returnRetry;
function applyTotal(id, value) {
  if(!Number.isSafeInteger(value)||value<0)return;
  const total=Math.max(liveTotals.get(id)||0,value);liveTotals.set(id,total);
  const cell=document.getElementById('total-'+id);if(cell)cell.textContent=number(total);
}
async function refreshTotals(){
  if(document.hidden||Date.now()<cooldownUntil)return;
  if(totalsPending){totalsAgain=true;return;}
  totalsPending=true;
  try{const data=await requestJSON('/day/1/api/totals',{cache:'no-store'});for(const item of data.totals)applyTotal(item.id,item.totalClicks);}
  catch{/* Chart refresh still reports errors; retry through reconnect/focus/fallback. */}
  finally{totalsPending=false;if(totalsAgain){totalsAgain=false;void refreshTotals();}}
}
function connectTotals(){
  if(document.hidden||totalsSocket||Date.now()<cooldownUntil)return;
  clearTimeout(totalsRetry);
  const url=new URL('/day/1/api/live-totals',location.href);url.protocol=location.protocol==='https:'?'wss:':'ws:';
  const socket=new WebSocket(url);totalsSocket=socket;
  socket.onopen=()=>void refreshTotals();
  socket.onmessage=event=>{try{const data=JSON.parse(event.data);if(data.id)applyTotal(data.id,data.totalClicks);}catch{}};
  socket.onerror=()=>socket.close();
  socket.onclose=()=>{if(totalsSocket!==socket)return;totalsSocket=null;totalsRetry=setTimeout(connectTotals,Math.max(2000,cooldownUntil-Date.now()));};
}
function resumeTotals(){
  if(document.hidden)return;
  connectTotals();void refreshTotals();
  clearTimeout(returnRetry);returnRetry=setTimeout(refreshTotals,2000);
}
const streams = new Map();
const connections = new Map();
const reconnectTimers = new Set();
const number = n => new Intl.NumberFormat().format(n);
const text = (tag, value, className) => { const el = document.createElement(tag); el.textContent = value; if (className) el.className = className; return el; };
async function copy(value, button) {
  try { await navigator.clipboard.writeText(value); button.textContent = 'Copied'; setTimeout(() => button.textContent = 'Copy link', 1800); }
  catch { $('error').hidden = false; $('error').textContent = 'Clipboard unavailable. Select and copy the displayed link.'; }
}
function schedule() { clearTimeout(timer); timer = setTimeout(refresh, Math.max(200, lastRefresh + 60000 - Date.now(), cooldownUntil - Date.now())); }
async function refresh() {
  if (Date.now() < cooldownUntil) { schedule(); return; }
  if (refreshing || submitting) { pending = true; return; }
  refreshing = true; lastRefresh = Date.now();
  try {
    const data = await requestJSON('/day/1/api/dashboard', { cache: 'no-store' }); render(data);
    $('error').hidden = !data.truncated;
    $('error').textContent = data.truncated ? 'Showing the latest 10,000 events. Counts are a capped sample of the last 24 hours.' : '';
  } catch (error) { $('error').hidden = false; $('error').textContent = error.message; if (Date.now()<cooldownUntil) { stopStreams(); $('connection').textContent='Updates paused · retrying after the reset'; schedule(); } }
  finally { refreshing = false; if (pending) { pending = false; schedule(); } else if (!submitting) connect('/day/1/api/click-events'); }
}
function render(data) {
  $('clicks').textContent = number(data.count) + (data.truncated ? '+' : '');
  $('campaigns').textContent = data.links.length;
  const top = data.links.reduce((best, link) => link.clicks > (best?.clicks || 0) ? link : best, null);
  $('top').textContent = top?.campaign || 'No clicks yet';
  $('top-detail').textContent = top ? `${number(top.clicks)} recorded clicks` : 'Your next campaign starts here';
  $('updated').textContent = 'Updated ' + new Date(data.now).toLocaleTimeString([], { hour:'2-digit', minute:'2-digit' });
  const max = Math.max(1, ...data.buckets);
  $('chart').replaceChildren(...data.buckets.map((count, i) => { const bar = text('div', '', 'bar' + (!count ? ' zero' : '')); bar.style.height = `${Math.max(2, count / max * 100)}%`; bar.title = `${24-i} hours ago: ${count} recorded clicks`; return bar; }));
  $('chart').setAttribute('aria-label', `Last 24 hours, oldest to newest: ${data.buckets.join(', ')} recorded clicks per hour.`);
  const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });
  $('countries').replaceChildren(...(data.countries || []).map(({country, clicks}) => {
    const row = text('div', '', 'country-row');
    let name = 'Unknown';
    if (country !== 'Unknown') { try { name = regionNames.of(country); } catch { name = country; } }
    row.append(text('span', name), text('strong', number(clicks)));
    const bar = text('div', '', 'country-bar'); bar.style.width = `${Math.max(1, clicks / Math.max(1, data.count) * 100)}%`;
    row.append(bar); return row;
  }));
  if (!data.countries?.length) $('countries').append(text('p', 'Countries appear as links are opened.', 'empty'));
  $('recent-count').textContent = `${data.recent.length} latest events`;
  $('recent').replaceChildren(...data.recent.map(event => {
    const row = text('div', '', 'event'); const time = text('time', new Date(event.occurredAt).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',second:'2-digit'})); time.dateTime = new Date(event.occurredAt).toISOString();
    row.append(text('span', event.campaign, 'event-name'), time); return row;
  }));
  if (!data.recent.length) $('recent').append(text('p', 'The first click starts the story.', 'empty'));
  campaignLinks=data.links;renderCampaignPage();
}
function renderCampaignPage(){
  const pageCount=Math.max(1,Math.ceil(campaignLinks.length/campaignPageSize));campaignPage=Math.min(campaignPage,pageCount-1);
  $('links-empty').hidden=campaignLinks.length>0;
  $('campaign-page').textContent=campaignLinks.length?`Page ${campaignPage+1} of ${pageCount} · ${campaignPage*campaignPageSize+1}–${Math.min((campaignPage+1)*campaignPageSize,campaignLinks.length)} of ${campaignLinks.length} campaigns`:'No campaigns';
  $('campaign-prev').disabled=campaignPage===0;$('campaign-next').disabled=campaignPage>=pageCount-1;
  $('links').replaceChildren(...campaignLinks.slice(campaignPage*campaignPageSize,(campaignPage+1)*campaignPageSize).map(link => {
    const row = document.createElement('tr'), name = document.createElement('td'), short = document.createElement('td'), actions = document.createElement('td');
    name.append(text('strong', link.campaign), text('small', link.destination));
    const a = text('a', link.shortPath, 'short'); a.href = link.shortPath; a.target = '_blank'; a.rel = 'noreferrer'; short.append(a);
    const button = text('button', 'Copy link', 'secondary'); button.type = 'button'; button.addEventListener('click', () => copy(new URL(link.shortPath, location.origin).href, button)); actions.append(button);
    const created = document.createElement('td');
    const date = new Date(link.createdAt);
    const stamp = text('time', new Intl.DateTimeFormat('en-US', { month:'short', day:'numeric', year:'numeric' }).format(date));
    stamp.dateTime = date.toISOString(); stamp.title = date.toLocaleString(); created.append(stamp);
    applyTotal(link.id,link.totalClicks);
    const total=text('td',number(liveTotals.get(link.id)||0));total.id='total-'+link.id;
    row.append(name, short, total, created, actions); return row;
  }));
}
$('campaign-prev').onclick=()=>{campaignPage=Math.max(0,campaignPage-1);renderCampaignPage();};
$('campaign-next').onclick=()=>{campaignPage++;renderCampaignPage();};
$('create-form').addEventListener('submit', async event => {
  event.preventDefault();
  if (Date.now() < submissionCooldownUntil) { $('form-status').textContent = `Link creation is paused. Try again after ${new Date(submissionCooldownUntil).toLocaleTimeString()}.`; return; }
  submitting = true; stopStreams(); $('submit').disabled = true; $('submit').textContent = 'Creating…'; $('form-status').textContent = 'Creating your short link…'; $('created').hidden = true;
  try {
    const data = await requestJSON('/day/1/api/links', { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ campaign:$('campaign').value, destination:$('destination').value }) });
    const url = new URL(data.shortPath, location.origin).href; $('created').hidden = false; $('created-link').href = url; $('created-link').textContent = url;
    $('copy-created').onclick = () => copy(url, $('copy-created')); $('campaign').value = ''; $('destination').value = ''; $('form-status').textContent = 'Your short link is ready. Copy it or open it to test.';
  } catch(error) { $('form-status').textContent = error.message; }
  finally { submitting = false; $('submit').disabled = false; $('submit').textContent = 'Create short link'; await refresh(); }
});
// Release persistent connections before a write so HTTP/1.1 browser limits cannot starve it.
function stopStreams() {
  for (const connection of connections.values()) connection.close();
  connections.clear(); streams.clear();
  for (const retry of reconnectTimers) clearTimeout(retry);
  reconnectTimers.clear();
}
function connect(path) {
  if (document.hidden || submitting || refreshing || Date.now() < cooldownUntil || connections.has(path)) return;
  const stream = new EventSource(path); connections.set(path, stream); streams.set(path, false);
  const status = () => { const live = [...streams.values()].every(Boolean); $('connection').textContent = live ? 'Live updates connected' : 'Reconnecting · refresh available'; $('connection').className = 'connection' + (live ? ' live' : ''); };
  stream.onopen = () => { streams.set(path, true); status(); };
  stream.onmessage = event => { try { if (JSON.parse(event.data).changed) schedule(); } catch { /* Ignore non-data keepalives. */ } };
  stream.onerror = () => {
    stream.close(); connections.delete(path); streams.set(path, false); status();
    const retry = setTimeout(() => { reconnectTimers.delete(retry); connect(path); }, Math.max(60000, cooldownUntil-Date.now()));
    reconnectTimers.add(retry);
  };
}
$('refresh').onclick = () => {void refresh();resumeTotals();};
refresh();
// Reconcile rolling-window expiry and any missed signals; SSE is the primary path.
setInterval(() => { if (!document.hidden) void refresh(); }, 60000);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    stopStreams();clearTimeout(totalsRetry);clearTimeout(returnRetry);const socket=totalsSocket;totalsSocket=null;socket?.close();
  } else {
    resumeTotals();
    if (Date.now()-lastRefresh>=60000) refresh(); else connect('/day/1/api/click-events');
  }
});

resumeTotals();
window.addEventListener('focus',resumeTotals);
window.addEventListener('pageshow',resumeTotals);
// Reconcile lost notifications without re-running the chart aggregation.
setInterval(()=>void refreshTotals(),10000);
