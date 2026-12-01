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
  return { campaign, destination: url.href };
}
// Fixed UTC-aligned windows; the caller must serialize this read/update under a record lock.
export function consumeQuota(record, now = Date.now()) {
  const next = {};
  for (const [name, duration, limit] of [['minute', 60000, 10], ['hour', 3600000, 100], ['day', 86400000, 500]]) {
    const start = Math.floor(now / duration) * duration;
    const count = record[name + 'Start'] === start ? (record[name + 'Count'] || 0) : 0;
    if (count >= limit) {
      const retryAfter = Math.max(1, Math.ceil((start + duration - now) / 1000));
      return { allowed: false, retryAfter };
    }
    next[name + 'Start'] = start;
    next[name + 'Count'] = count + 1;
  }
  return { allowed: true, next };
}
