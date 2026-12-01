import { Resource, databases, transaction } from 'harper';
import { randomUUID } from 'node:crypto';
import { allocateCode, shortPath, consumeQuota, validateLink, fail } from './lib/domain.js';
const { ShortLink, ClickEvent, CreationQuota } = databases.advent_day01;
const json = (data) => ({ data, headers: { 'Cache-Control': 'no-store' } });

export class Links extends Resource {
  static path = '/day/1/api/links';
  allowCreate() { return true; }
  async post(data) {
    const input = validateLink(await data);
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
        data: { title: `This demo has reached its creation limit. Try again in ${Math.ceil(admission.retryAfter / 60)} minute(s).` }
      };
      quota.update(admission.next);
      await quota.save();
      const id = await allocateCode(id => ShortLink.get(id));
      const link = { id, ...input, createdAt: Date.now() };
      await ShortLink.put(id, link);
      return json({ ...link, shortPath: shortPath(id) });
    });
  }
}

export class Redirect extends Resource {
  static path = '/day/1/r/:id';
  allowRead() { return true; }
  async get() {
    const context = this.getContext();
    const target = { id: this.getId() };
    const link = await ShortLink.get(target.id);
    if (!link) fail('This short link does not exist.', 404);
    // HEAD/link inspection does not add a click. GET previews and bots can.
    if (context.method !== 'HEAD') {
      const id = randomUUID();
      await ClickEvent.put(id, { id, linkId: link.id, occurredAt: Date.now() });
    }
    return { status: 302, headers: { Location: link.destination, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' }, body: '' };
  }
}

export class Dashboard extends Resource {
  static path = '/day/1/api/dashboard';
  allowRead() { return true; }
  async get() {
    const now = Date.now(), since = now - 86400000;
    const links = [], events = [];
    for await (const link of ShortLink.search({ sort: { attribute: 'createdAt', descending: true }, limit: 100 })) links.push(link);
    for await (const click of ClickEvent.search({ conditions: [{ attribute: 'occurredAt', comparator: 'greater_than_equal', value: since }], sort: { attribute: 'occurredAt', descending: true }, limit: 10001 })) events.push(click);
    const truncated = events.length > 10000;
    if (truncated) events.length = 10000;
    const counts = new Map(), buckets = Array(24).fill(0);
    for (const event of events) {
      counts.set(event.linkId, (counts.get(event.linkId) || 0) + 1);
      const bucket = Math.floor((event.occurredAt - since) / 3600000);
      if (bucket >= 0 && bucket < 24) buckets[bucket]++;
    }
    return json({ now, since, truncated, count: events.length, buckets,
      links: links.map(link => ({ ...link, clicks: counts.get(link.id) || 0, shortPath: shortPath(link.id) })),
      recent: events.slice(0, 12).map(event => ({ ...event, campaign: links.find(link => link.id === event.linkId)?.campaign || 'Earlier campaign' })) });
  }
}

// Native table subscriptions work across workers; Pro replicates table changes.
// Streams are invalidation signals. Clients reload a complete bounded snapshot on
// initial load and periodically, rather than treating event delivery as exactly-once accounting.
export class ClickFeed extends Resource {
  static path = '/day/1/api/click-events';
  allowRead() { return true; }
  async *connect() {
    const subscription = await ClickEvent.subscribe();
    try { yield { data: { ready: true } }; for await (const event of subscription) yield { data: { changed: true } }; }
    finally { await subscription.return?.(); }
  }
}
export class LinkFeed extends Resource {
  static path = '/day/1/api/link-events';
  allowRead() { return true; }
  async *connect() {
    const subscription = await ShortLink.subscribe();
    try { yield { data: { ready: true } }; for await (const event of subscription) yield { data: { changed: true } }; }
    finally { await subscription.return?.(); }
  }
}
