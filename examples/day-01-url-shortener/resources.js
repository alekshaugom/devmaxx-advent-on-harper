import { Resource, databases, secrets } from 'harper';
import { randomBytes, randomUUID } from 'node:crypto';
import { authorizeKey, validateLink, fail } from './lib/domain.js';
const { ShortLink, ClickEvent } = databases.advent_day01;
const json = (data) => ({ data, headers: { 'Cache-Control': 'no-store' } });

export class Links extends Resource {
  static path = '/day/1/api/links';
  allowCreate() { return true; } // The handler enforces the separate owner key.
  async post(data) {
    const context = this.getContext();
    authorizeKey(secrets.URL_SHORTENER_ADMIN_KEY || process.env.URL_SHORTENER_ADMIN_KEY, context.headers.get('x-owner-key'));
    const input = validateLink(await data);
    // 128 random bits: no shared sequence or cross-region counter.
    const id = randomBytes(16).toString('base64url');
    const link = { id, ...input, createdAt: Date.now() };
    await ShortLink.put(id, link);
    return json({ ...link, shortPath: `/day/1/r/${id}` });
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
      links: links.map(link => ({ ...link, clicks: counts.get(link.id) || 0, shortPath: `/day/1/r/${link.id}` })),
      recent: events.slice(0, 12).map(event => ({ ...event, campaign: links.find(link => link.id === event.linkId)?.campaign || 'Earlier campaign' })) });
  }
}

// Native table subscriptions work across workers; Pro replicates table changes.
// Streams are invalidation signals. Clients reload a complete bounded snapshot on
// open/reconnect, rather than treating event delivery as exactly-once accounting.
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
