import { Resource } from 'harper';
// Preserve already-shared Day 1 links after moving the dashboard under /day/1/.
export class LegacyShortLink extends Resource {
  static path = '/r/:id';
  allowRead() { return true; }
  get() {
    return { status: 307, headers: { Location: `/day/1/r/${encodeURIComponent(this.getId())}`, 'Cache-Control': 'no-store' }, body: '' };
  }
}
