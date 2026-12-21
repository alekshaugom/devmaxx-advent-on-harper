import { Resource, server, databases } from 'harper';
import { installSecurity } from './security.js';
import { observe } from './observer.js';
import { releaseSchedule } from './calendar.js';
import { days, preview } from './schedule.js';
installSecurity(server, observe, releaseSchedule(days, preview));
import { auditRuntime } from './runtime-audit.js';
void auditRuntime({clickExpirationMS:databases.advent_day01.ClickEvent.expirationMS,linkExpirationMS:databases.advent_day01.ShortLink.expirationMS});
// Preserve already-shared Day 1 links after moving the dashboard under /day/1/.
export class LegacyShortLink extends Resource {
  static path = '/r/:id';
  allowRead() { return true; }
  get() {
    return { status: 307, headers: { Location: `/day/1/r/${encodeURIComponent(this.getId())}`, 'Cache-Control': 'no-store' }, body: '' };
  }
}

// The hub owns this deliberate root-level exception for shared short links.
import { Redirect } from './days/1/resources.js';
export class RootShortLink extends Redirect {
  static path = '/:id';
  async get() {
    if (!/^[A-Za-z0-9]{7}$/.test(this.getId())) throw Object.assign(new Error('Not found.'), {statusCode:404});
    return super.get();
  }
}
