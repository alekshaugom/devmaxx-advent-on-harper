import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { isIP } from 'node:net';
import { Reader } from 'mmdb-lib';

// Local lookup only: addresses are neither persisted nor sent to a lookup service.
const reader = new Reader(gunzipSync(readFileSync(new URL('./geo/country.mmdb.gz', import.meta.url))));
export function countryForAddress(address) {
  if (typeof address !== 'string') return null;
  if (address.startsWith('::ffff:')) address = address.slice(7);
  if (!isIP(address)) return null;
  try {
    const country = reader.get(address)?.country?.iso_code;
    return /^[A-Z]{2}$/.test(country || '') && country !== 'ZZ' ? country : null;
  } catch { return null; }
}
export function countryForRequest(context) {
  // Harper's transport address includes Fabric's trusted PROXY-protocol address.
  // Never accept X-Forwarded-For or country headers supplied by a visitor.
  return countryForAddress(context?.ip ?? context?.requestContext?.ip);
}
export function countryCounts(events) {
  const counts = new Map();
  for (const event of events) {
    const code = /^[A-Z]{2}$/.test(event.country || '') ? event.country : 'Unknown';
    counts.set(code, (counts.get(code) || 0) + 1);
  }
  return [...counts].map(([country, clicks]) => ({ country, clicks })).sort((a,b) => b.clicks-a.clicks || a.country.localeCompare(b.country));
}
