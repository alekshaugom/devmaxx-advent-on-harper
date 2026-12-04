# Day 4 — Papertrail

Run `npm run dev`, then open http://localhost:10426/day/4/.
Day 4 is included in the combined Advent hub release.

Papertrail stores paste bodies using Harper native `Blob` storage, separate from
metadata records in private `advent_day04` tables. `createBlob` waits for content to
be written before commit. Earlier string-backed local drafts convert on their next
cache fill, keeping their original links and deletion keys.
The 60-second copy is an application cache, not a CDN. Browser/API/raw responses use
no-store. No external object-storage service or CDN is required by this build; large-scale performance is not claimed.

## Safeguards

- Text ≤65,536 UTF-8 bytes; JSON envelope ≤400,000 bytes to permit JSON escaping.
  Ingress bounds streamed bytes before parsing, rejects compression, and times out
  body reads after five seconds. No attachments, URL fetching, execution or HTML rendering.
- Up to 100 MiB retained text and 2,000 pastes, enforced under a shared Harper record
  lock with creation/deletion in the same transaction. Cache duplicates may add up
  to another 100 MiB, plus metadata/index/storage overhead. This is not a disk quota.
- Creation: five attempts per connection per minute and 30 per worker per minute;
  durable global admission: 30 successful creations/minute and 500/day. Ingress
  identity is a short-lived keyed IP hash, not authenticated identity. Shared NATs
  share the allowance. Ingress bounds writes to four and reads to 16 per worker.
- Retention: 1h, 1d (default), 7d. A server-defined harmless sample lasts 60 seconds.
- No automated secret scanning. The editor keeps the unlisted/not-private reminder.
- A random 128-bit link is unlisted, not private. No enumeration endpoint. Noindex
  response headers and page metadata; no paste text in receipts or analytics.
- Separate random 192-bit deletion credential; server stores only its SHA-256 hash.
  Browser keeps the latest 100 deletion credentials in localStorage, never in URLs.
  The interface lets users copy a credential or supply one on another browser.
- All reads, cache fills, creates, deletes, and cleanup use the same shared lock.
  This intentionally serializes Day 4 work to avoid stale-fill races in a small demo.
  No lock fallback; lock failure fails closed. Fabric requires a verified lock home map for advent_day04.
- Expiration is checked before and after content lookup; cleanup removes up to 20
  expired records every 30 seconds per worker under that lock. Unreclaimed bytes
  remain charged to the budget. A failed cleanup retries and never extends access.
- Delete removes metadata, text, and the cache copy transactionally. Already in-flight
  responses, displayed content, saved copies, and downloads cannot be retracted.
- A separate browser-only illustration uses fixed harmless labels to explain
  origin deletion, CDN purge, and browser freshness. It touches no user content.

## Verification

`npm test`, `npm run test:integration`, `node scripts/day04-integration.mjs`,
`npm run test:security`, and previous-day integration scripts, against local ports
10426 / 10425 only. Deploy only the allowlisted combined hub.

## Local verification — December 4, 2026

Initial unit tests passed, including byte limits, ingress handling,
and source walkthrough consistency. Hub/Day 1 integration, security, Day 2 integration
and visual-playground checks, and Day 3 integration passed. Day 4 integration verified
concurrent creation, cache hits, parallel reads, plain-text raw responses, rejected
unauthorized deletion, deletion/purge, the exact size boundary, private tables, and
unavailability after a previously cached sample expired. Desktop and 390px phone
checks verified creation, literal script rendering, bounded reads, deletion, and
privacy messaging. The initial draft archive excluded Day 4 until publication.

## Your pastes

The browser remembers up to 100 created links, metadata, and separate deletion keys.
An authenticated-by-capability list request verifies each saved key before returning
its title and expiry; it never enumerates the database or returns content or keys.
Countdowns run locally, with refresh on startup or explicit request. Earlier saved
keys are hydrated into the list automatically. Cleared browser data cannot be recovered
without saved credentials. Each paste is immutable, not an editable version history.

Native Blob reference: https://docs.harper.fast/reference/v5/database/schema

Follow-up verification: 43 unit tests passed; the saved-link API rejects missing or
wrong credentials and oversized lists. Native Blob files were verified in the local
Harper blob directory. Original string-backed links remain readable after conversion.
Blob file reclamation follows Harper’s native lifecycle; the quota tracks live content,
not an exact filesystem allocation.
