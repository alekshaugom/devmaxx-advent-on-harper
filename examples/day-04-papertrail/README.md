# Day 4 — Papertrail

Run `npm run dev` and open http://localhost:10426/day/4/. Deploy only the combined
allowlisted `advent-hub` package. Day 4 uses its own private `advent_day04` database.

## Storage and consistency

Paste text lives in Harper native Blob storage, separate from metadata. The
60-second application cache is not a CDN. Browser, raw, and API responses use
no-store. Code is displayed as plain text, never executed.

Day 4 does not acquire record locks. Each worker queues only its own creates;
other workers and servers proceed independently. Creation scans at most 2,000
visible metadata records, summing bytes and count against targets of 100 MiB and
2,000 pastes. Expired records remain counted until cleanup. There is no shared
last-write-wins counter to lose updates. Replication lag and simultaneous admissions
can overshoot the targets; stale records can temporarily refuse admission after a
delete. This is an approximate content allowance, not a hard disk quota. Cache
copies, metadata, indexes, and native Blob reclamation add storage overhead.

Creation also checks independently keyed PasteAdmission receipts: at most 500
receipts for the current UTC day, targeting 30 creations/minute and 500/day.
These aggregate targets are approximate for the same replication reason. Receipts
survive paste deletion and expire after two days. Pre-upgrade creations have no
receipt; aggregate accounting begins with this release. Old PasteBudget records
are unused and may remain in existing installations; no lock map changes are needed.

## Strict safeguards retained

- Text ≤65,536 UTF-8 bytes; title ≤80 characters; allowed retention 1h, 1d, or 7d.
  A fixed harmless sample expires after 60 seconds.
- Streamed JSON envelope ≤400,000 bytes, compression rejected, five-second body
  deadline. No attachments, URL fetching, HTML rendering, or code execution.
- Ingress permits five creation attempts/connection/minute and 30/worker/minute;
  four concurrent writes and 16 concurrent reads per worker. These limits remain
  local to their connection/worker and reset on restart. Shared NATs share limits.
- Unlisted, not private. No automated secret scanning. No public listing endpoint.
  Random 128-bit links and separate 192-bit deletion credentials; hashes on server.
- Browser localStorage remembers up to 100 links and deletion keys, not bodies.
  Listing verifies each key and returns metadata only. Clearing browser data loses
  this history and its keys. Each paste is immutable.

## Expiration and deletion

Every read checks local metadata, and expiration before returning content. A second
metadata check after reading the Blob catches locally visible deletion. There is no
claim of immediate cross-server deletion: a server may serve an older copy until
replication catches up, and in-flight responses cannot be recalled. A cache fill
racing with deletion may leave a temporary cache record, but missing metadata
prevents access once the deletion is visible. Cache records expire after 60 seconds.
Legacy string bodies are read without rewriting them, preventing a read from
recreating deleted text. Cleanup removes at most 20 expired pastes every 30 seconds;
duplicate cleanup is safe. Cleanup failures retry without extending access.

## Verification

Run `npm test`, `npm run test:integration`, `node scripts/day04-integration.mjs`,
and `npm run test:security`. Integration checks include creation, saved links,
concurrent reads, raw text, credential rejection, deletion, exact byte boundary,
private tables, and actual expiration after a warm cache.
