import { timingSafeEqual } from 'node:crypto';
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
export function authorizeKey(expected, supplied) {
  if (!expected || expected.length < 24) fail('Link creation is not configured.', 503);
  if (typeof supplied !== 'string') fail('Enter the owner key to create links.', 403);
  const a = Buffer.from(expected), b = Buffer.from(supplied);
  if (a.length !== b.length || !timingSafeEqual(a, b)) fail('The owner key is incorrect.', 403);
}
