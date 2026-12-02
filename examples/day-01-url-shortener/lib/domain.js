import { alexPickDestinations } from './alex-picks.js';
import { randomInt } from 'node:crypto';
export function fail(message, statusCode = 400) {
  throw Object.assign(new Error(message), { statusCode });
}
export function validateLink(input) {
  if (!input || typeof input !== 'object') fail('Provide a campaign and destination URL.');
  const campaign = typeof input.campaign === 'string' ? input.campaign.trim() : '';
  if (!campaign || campaign.length > 80) fail('Campaign must contain 1–80 characters.');
  if (typeof input.destination !== 'string' || input.destination.length > 2048) fail('Provide a URL of at most 2,048 characters.');
  let url;
  try { url = new URL(input.destination); } catch { fail('Enter a complete http:// or https:// URL.'); }
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) fail('Use an HTTP(S) URL without embedded credentials.');
  assertDestination(url);
  return { campaign, destination: url.href };
}
// Fixed UTC-aligned windows; the caller must serialize this read/update under a record lock.
export function consumeQuota(record, now = Date.now()) {
  const next = {};
  for (const [name, duration, limit] of [['minute', 60000, 120], ['hour', 3600000, 2000], ['day', 86400000, 10000]]) {
    const start = Math.floor(now / duration) * duration;
    const count = record[name + 'Start'] === start ? (record[name + 'Count'] || 0) : 0;
    if (count >= limit) {
      const retryAfter = Math.max(1, Math.ceil((start + duration - now) / 1000));
      return { allowed: false, retryAfter, limit, window: name };
    }
    next[name + 'Start'] = start;
    next[name + 'Count'] = count + 1;
  }
  return { allowed: true, next };
}

const alphabet = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const reserved = new Set(['metrics', 'healthz', 'readyz', 'favicon', 'robots', 'sitemap', 'status', 'day']);
export const shortPath = id => /^[A-Za-z0-9]{7}$/.test(id) ? `/${id}` : `/day/1/r/${id}`;
// Call while holding the shared creation lock, through the link write/commit.
export async function allocateCode(exists, generate = () => Array.from({length:7}, () => alphabet[randomInt(62)]).join('')) {
  for (let attempt = 0; attempt < 20; attempt++) {
    const code = generate();
    if (/^[A-Za-z0-9]{7}$/.test(code) && !reserved.has(code.toLowerCase()) && !await exists(code)) return code;
  }
  fail('Unable to allocate a short link. Please try again.', 503);
}

export function assertDestination(url) {
  const allowed = new Set(['example.com', 'devmaxx.dev', 'www.devmaxx.dev', 'harper.fast', 'www.harper.fast', 'docs.harper.fast', 'github.com']);
  if(url.protocol !== 'https:' || url.port || (!allowed.has(url.hostname.toLowerCase()) && !alexPickDestinations.has(url.href))) fail('Use an HTTPS link to example.com, Devmaxx, Harper, GitHub, or an approved destination already listed in the campaign table.');
}
export function consumeUsage(record, limits, now=Date.now()) {
  const next={};
  for(const [name,duration,limit] of limits){const start=Math.floor(now/duration)*duration;const count=record[name+'Start']===start?(record[name+'Count']||0):0;
    if(count>=limit)return {allowed:false,retryAfter:Math.max(1,Math.ceil((start+duration-now)/1000))};
    next[name+'Start']=start;next[name+'Count']=count+1;
  }
  return {allowed:true,next};
}
