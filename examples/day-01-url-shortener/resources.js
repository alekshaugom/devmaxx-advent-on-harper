import { Resource, databases, transaction } from 'harper';
import { countryForRequest, countryCounts } from './lib/country.js';
import { clickAccounting, campaignOrder } from './lib/campaigns.js';
import { sharedSnapshot } from './lib/snapshot.js';
import { randomUUID } from 'node:crypto';
import { assertDestination, consumeUsage, allocateCode, shortPath, consumeQuota, validateLink, fail } from './lib/domain.js';
const { ShortLink, ClickEvent, ClickTotal, CreationQuota, UsageQuota } = databases.advent_day01;
const accounting = clickAccounting({ totals: ClickTotal, events: ClickEvent, transaction });
const json = (data) => ({ data, headers: { 'Cache-Control': 'no-store' } });

export class Links extends Resource {
  static path = '/day/1/api/links';
  allowCreate() { return true; }
  async post(data) {
    let parsed;
    try { parsed=await data; } catch(error) { if(error instanceof SyntaxError || error.name==='SyntaxError')fail('Provide valid JSON.');throw error; }
    const input = validateLink(parsed);
    return transaction(async () => {
      const quota = await CreationQuota.lock('public-demo', { timeout: 3000 });
      const admission = consumeQuota({
        minuteStart: quota.minuteStart, minuteCount: quota.minuteCount,
        hourStart: quota.hourStart, hourCount: quota.hourCount,
        dayStart: quota.dayStart, dayCount: quota.dayCount
      });
      if (!admission.allowed) return {
        status: 429,
        headers: { 'Cache-Control': 'no-store', 'Retry-After': String(admission.retryAfter) },
        data: { title: `This demo has created ${admission.limit.toLocaleString('en-US')} links in the current ${admission.window}. Creation reopens at ${new Date(Date.now()+admission.retryAfter*1000).toISOString().slice(11,19)} UTC. Browsing stays available.` }
      };
      quota.update(admission.next);
      await quota.save();
      const id = await allocateCode(id => ShortLink.get(id));
      const link = { id, ...input, createdAt: Date.now() };
      await ShortLink.put(id, link);
      await ClickTotal.put(id, { id, total: 0 });
      dashboardSnapshot.clear();
      return json({ ...link, shortPath: shortPath(id) });
    });
  }
}

export class Redirect extends Resource {
  static path = '/day/1/r/:id';
  allowRead() { return true; }
  async get() {
    const limited=await admitUsage('redirect',3000,100000);if(limited)return limited;
    const context = this.getContext();
    const target = { id: this.getId() };
    const link = await ShortLink.get(target.id);
    if (!link) fail('This short link does not exist.', 404);
    assertDestination(new URL(link.destination));
    // HEAD/link inspection does not add a click. GET previews and bots can.
    if (context.method !== 'HEAD') {
      const id = randomUUID();
      await accounting.record({ id, linkId: link.id, occurredAt: Date.now(), country: countryForRequest(context) });
    }
    return { status: 302, headers: { Location: link.destination, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' }, body: '' };
  }
}

export class Dashboard extends Resource {
  static path = '/day/1/api/dashboard';
  allowRead() { return true; }
  async get() {
    return json(await dashboardSnapshot.get());
  }
}
const dashboardSnapshot = sharedSnapshot(async () => {
    const now = Date.now(), since = now - 86400000;
    const links = [], events = [];
    for await (const link of ShortLink.search({ sort: { attribute: 'createdAt', descending: true }, limit: 1000 })) { if (!link.archived && links.length < 200) links.push(link); }
    for await (const click of ClickEvent.search({ conditions: [{ attribute: 'occurredAt', comparator: 'greater_than_equal', value: since }], sort: { attribute: 'occurredAt', descending: true }, limit: 10001 })) events.push(click);
    // Archived campaigns remain usable as redirects, but never appear in public activity.
    const visible = new Map();
    for (const id of new Set(events.map(event => event.linkId))) {
      const link = await ShortLink.get(id);
      visible.set(id, link && !link.archived ? link : null);
    }
    const visibleEvents = events.filter(event => visible.get(event.linkId));
    const truncated = events.length > 10000;
    events.splice(0, events.length, ...visibleEvents);
    if (events.length > 10000) events.length = 10000;
    const counts = new Map(), buckets = Array(24).fill(0);
    for (const event of events) {
      counts.set(event.linkId, (counts.get(event.linkId) || 0) + 1);
      const bucket = Math.floor((event.occurredAt - since) / 3600000);
      if (bucket >= 0 && bucket < 24) buckets[bucket]++;
    }
    const totals = new Map();
    for (const link of links) totals.set(link.id, await accounting.total(link.id));
    links.sort(campaignOrder);
    return { now, since, truncated, count: events.length, buckets, countries: countryCounts(events),
      links: links.map(link => ({ id: link.id, campaign: link.campaign, destination: link.destination, createdAt: link.createdAt, totalClicks: totals.get(link.id), clicks: counts.get(link.id) || 0, shortPath: shortPath(link.id) })),
      recent: events.slice(0, 12).map(event => ({ id: event.id, occurredAt: event.occurredAt, campaign: visible.get(event.linkId).campaign })) };
}, 5000);


async function admitUsage(key, perMinute, perDay) {
  return transaction(async()=>{
    const record=await UsageQuota.lock(key,{timeout:3000});
    const result=consumeUsage({minuteStart:record.minuteStart,minuteCount:record.minuteCount,dayStart:record.dayStart,dayCount:record.dayCount},[['minute',60000,perMinute],['day',86400000,perDay]]);
    if(!result.allowed)return {status:429,headers:{'Cache-Control':'no-store','Retry-After':String(result.retryAfter)},data:{title:'Demo usage limit reached. Please try again later.'}};
    record.update(result.next);await record.save();
  });
}
// Per-worker connection ceiling plus finite lifetime; HTTP middleware also limits reconnect requests.
let activeStreams=0;
function feed(table, context) {
  if(activeStreams>=32)fail('Too many live connections. Please retry shortly.',429);
  activeStreams++;
  return (async function*(){
  let subscription,iterator,timer;
  const close=()=>iterator?.return?.();
  try {
    subscription=await table.subscribe();
    iterator=subscription[Symbol.asyncIterator]();
    timer=setTimeout(close,60000);timer.unref?.();context.signal?.addEventListener('abort',close,{once:true});
    yield {data:{ready:true}};
    while(true){const event=await iterator.next();if(event.done)break;yield {data:{changed:true}};}
  } finally {clearTimeout(timer);context.signal?.removeEventListener('abort',close);await close();activeStreams--;}
  })();
}
export class ClickFeed extends Resource {
  static path='/day/1/api/click-events';
  allowRead(){return true;}
  connect(){return feed(ClickEvent,this.getContext());}
}
export class LinkFeed extends Resource {
  static path='/day/1/api/link-events';
  allowRead(){return true;}
  connect(){return feed(ShortLink,this.getContext());}
}

// Lightweight, uncached reconciliation for focus/reconnect; no chart scans.
export class Totals extends Resource {
  static path='/day/1/api/totals';
  allowRead(){return true;}
  async get(){
    const totals=[];
    for await(const link of ShortLink.search({sort:{attribute:'createdAt',descending:true},limit:1000})) {
      if(!link.archived) totals.push({id:link.id,totalClicks:await accounting.total(link.id)});
      if(totals.length>=200)break;
    }
    return json({totals});
  }
}
export class LiveTotals extends Resource {
  static path='/day/1/api/live-totals';
  allowRead(){return true;}
  connect(incomingMessages){
    if(activeStreams>=32)fail('Too many live connections. Please retry shortly.',429);
    const context=this.getContext();
    const origin=context.headers?.get?.('origin') ?? context.headers?.origin;
    const permitted=new Set(['https://2026.devmaxx-advent.harperfabric.com','https://1ir-us-central1-a-1.2026.devmaxx-advent.harperfabric.com','https://4hw-us-west4-a-1.2026.devmaxx-advent.harperfabric.com','http://localhost:10426','http://127.0.0.1:10426']);
    if(!permitted.has(origin))fail('Origin not permitted.',403);
    activeStreams++;
    return (async function*(){
      let subscription,iterator,timer;
      const close=()=>iterator?.return?.();
      try {
        subscription=await ClickTotal.subscribe({omitCurrent:true});
        iterator=subscription[Symbol.asyncIterator]();
        incomingMessages?.on?.('data',close);
        timer=setTimeout(close,60000);timer.unref?.();context.signal?.addEventListener('abort',close,{once:true});
        yield {ready:true};
        while(true){
          const event=await iterator.next();if(event.done)break;
          const id=event.value.id;
          const link=await ShortLink.get(id);if(!link||link.archived)continue;
          const counter=await ClickTotal.get(id);
          if(Number.isSafeInteger(counter?.total))yield {id,totalClicks:counter.total};
        }
      }finally{incomingMessages?.off?.('data',close);clearTimeout(timer);context.signal?.removeEventListener('abort',close);await close();activeStreams--;}
    })();
  }
}
