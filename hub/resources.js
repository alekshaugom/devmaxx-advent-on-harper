import { Resource } from 'harper';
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
