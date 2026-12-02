import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
const logo = readFileSync(new URL('./web/assets/harper-white.svg', import.meta.url), 'utf8').replace(/<\?xml[^>]*>/g, '');
const localTimeScript = "document.querySelectorAll('[data-reset]').forEach(el=>{el.textContent=new Date(Number(el.dataset.reset)).toLocaleTimeString([], {hour:'numeric',minute:'2-digit',second:'2-digit',timeZoneName:'short'});});";
const scriptHash = createHash('sha256').update(localTimeScript).digest('base64');
export function busyDetails(reason, limit, resetAt, now = Date.now()) {
  const messages = {
    connection: `Your connection has reached this demo server's allowance of ${limit} requests in the current one-minute window. Tabs and background updates share this allowance.`,
    server: `This demo server has reached its allowance of ${limit} requests in the current one-minute window.`,
    capacity: `This demo server is handling ${limit} requests at once. New requests are briefly paused while those finish.`,
    tracking: `This demo server has reached its connection-tracking allowance for the current one-minute window.`
  };
  return { reason, limit, resetAt, retryAfter: Math.max(1, Math.ceil((resetAt-now)/1000)), detail: messages[reason] };
}
export function busyResponse(request, details, securityHeaders) {
  const time = new Date(details.resetAt).toISOString().slice(11,19) + ' UTC';
  const title = 'A short pause. Then back to building.';
  const timing = details.reason === 'capacity' ? `Check again at ${time}. Capacity may be available sooner.` : `The request window resets at ${time}. You can try again then.`;
  const data = { status:429, title, ...details, message:`${details.detail} ${timing}` };
  const headers = {...securityHeaders, 'Cache-Control':'no-store', 'Retry-After':String(details.retryAfter), Vary:'Accept'};
  const html = request.method === 'GET' && request.headers?.get('accept')?.includes('text/html');
  headers['Content-Type'] = html ? 'text/html; charset=utf-8' : 'application/json';
  if (!html) return {status:429, headers, body:JSON.stringify(data)};
  headers['Content-Security-Policy'] = securityHeaders['Content-Security-Policy'].replace("script-src 'self'", "script-src 'self' 'sha256-" + scriptHash + "'");
  // Self-contained: the busy page needs no extra asset or script requests.
  return {status:429, headers, body:`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="refresh" content="60"><title>A short pause · Advent on Harper</title><style>
  *{box-sizing:border-box}body{margin:0;background:radial-gradient(ellipse at 100% 0%,#66376280,transparent 65%),radial-gradient(ellipse at 0% 100%,#23616460,transparent 65%),#20152f;color:#f5f5f5;font:16px/1.7 Ubuntu,Arial,sans-serif;min-height:100vh}main{max-width:1100px;margin:auto;padding:38px 30px 70px}header{display:flex;justify-content:space-between;align-items:center;gap:24px;border-bottom:1px solid #75628360;padding-bottom:30px}a{color:inherit;text-underline-offset:5px}.brand{display:flex;align-items:center;gap:20px;text-decoration:none}.brand svg{width:155px;height:40px}.brand span{font-size:21px}.eyebrow{font:11px monospace;letter-spacing:2px;color:#66ffcc;margin:0 0 22px}.layout{display:grid;grid-template-columns:1.4fr 1fr;gap:60px;align-items:center;margin:85px 0 45px}h1{font-size:clamp(46px,6vw,72px);line-height:1.04;letter-spacing:-3px;font-weight:500;margin:0 0 28px}h1 em{color:#ef91b3;font-style:normal}p{color:#d0bfdc;margin:14px 0}.card{padding:32px;background:linear-gradient(135deg,#ce4679,#813970 60%,#513574);box-shadow:12px 12px #7a3a8720;transform:rotate(2deg)}.card p{color:#fff}.card .label{font:11px monospace;letter-spacing:1px}.time{display:block;font:32px/1.5 monospace;margin:22px 0;color:#fff}.card small{display:block;color:#f3d8e8}.track{height:5px;background:linear-gradient(90deg,#66ffcc,#b897d3,#f1a1bf);margin:30px 0}.action{display:inline-block;background:#66ffcc;color:#15352d;text-decoration:none;padding:12px 22px;margin-top:18px;font-weight:600}.note{border-top:1px solid #75628360;padding-top:24px;font-size:13px;color:#c3b2d0}a:focus-visible{outline:2px solid #66ffcc;outline-offset:5px}@media(max-width:700px){main{padding:24px 22px}.layout{grid-template-columns:1fr;gap:30px;margin:45px 0}.card{transform:none}.brand{gap:12px}.brand span{font-size:17px}.brand svg{width:130px}header>a{font-size:12px}h1{letter-spacing:-2px}}
  </style></head><body><main><header><a class="brand" href="https://www.harper.fast/"><span>Advent on</span>${logo}</a><a href="/">Advent hub</a></header><div class="layout"><section><p class="eyebrow">DEMO REQUEST LIMIT</p><h1>A short pause.<br>Then back to <em>building.</em></h1><p>${details.detail}</p><p>This is a usage limit for the public demo, not a problem with your link.</p></section><aside class="card"><span class="label">${details.reason==='capacity'?'NEXT CHECK':'WINDOW RESETS'}</span><strong class="time" data-reset="${details.resetAt}">${time}</strong><p>${timing.replace(time, `<span data-reset="${details.resetAt}">${time}</span>`)}</p><div class="track" aria-hidden="true"></div><small>This page checks again automatically once a minute. Access depends on available capacity.</small><a class="action" href="">Try again</a></aside></div><p class="note">No need to keep refreshing. Existing links and saved campaigns stay in place. If you have several demo tabs open, closing extras can help reduce requests.</p></main><script>${localTimeScript}</script></body></html>`};
}
