# Day 6 — Commonroom

A small fictional social community with real Harper persistence, relationships, Blob photos, and live updates. Local URL: http://localhost:10426/day/6/.

## Experience

Thirty fictional people, six followed neighbors each, and an editorial calendar from November 1 to December 31, 2026. Two original posts each day have comments, likes and occasional reshares. Historical entries seed once. Future entries remain in the private source schedule until their UTC timestamps. The shared scheduler publishes at most four due actions per three-second tick and catches up after downtime. Future seasonal anecdotes are fiction, not predictions of actual news. Reviewed source cards cite NASA, UNESCO, and the UN; links are never fetched by the server.

Visitors create a guest profile without email/password. A random 192-bit browser-held credential authorizes writes. Only its SHA-256 hash is stored server-side. This is a bearer credential, not verified identity. Clearing browser storage loses access; no cross-device recovery is offered. Public profiles and contributions persist across restarts. Guests can delete their own posts/comments; associated thread content and reactions are removed too. Guest content is displayed as text, never HTML. Guest links use plain hostname cards; source metadata is curated. No arbitrary image uploads or URL scraping.

The three AI-created illustrations are stored as private Harper Blobs and served through bounded image routes. They are labeled as generated; they do not document actual people/events. Prompts and asset provenance are in `lib/photos/PROVENANCE.md`.

## Design

`CommunityEntry` stores canonical posts, comments and reshares. `CommunityEdge` stores unique likes and follows. `CommunityProfile` separates public data from credential hashes. `CommunityControl` serializes mutation, scheduling and retention with a record lock and exposes only revision-change signals through native SSE subscriptions. `CommunityPhoto` stores reusable image Blobs. All tables are private in `advent_day06`.

The implemented feed is chronological fan-out on read with stable timestamp/ID pagination. The educational alternative panel models fan-out-on-write counts; it does not implement or benchmark another backend. Reads scan a bounded dataset. Counts are derived from unique edges. A coarse shared write lock protects demo invariants, sacrificing throughput. Central owns the feed and scheduler. West relays Day 6 API requests to Central. A node-scoped record lock serializes writes on that single owner. If the owner is unreachable, West refuses mutations.

SSE is an invalidation hint, not a replay log. Clients reconcile from stored state on reconnect, foregrounding, and every 30 seconds while visible. Existing counts update in place; new posts wait behind a banner. Connections have a 60-second lifetime and an eight-stream per-worker ceiling.

## Budgets and retention

- 1,000 total posts/comments/reshares. Oldest conversations are evicted whole, including dependent reshares and their comments. This may leave the total below 1,000.
- 5,000 like/follow records; oldest likes are removed first if needed. Removed thread reactions are deleted in the same mutation transaction.
- 200 profiles including the 30 fictional profiles; max 20 new guests/day.
- Guest/control actions: 40/minute and 800/day, persisted shared UTC windows. Per-profile pacing: one write per second.
- Shared live sessions: at most 20 generated actions, one per three seconds, a 90-second deadline, 150 seconds between starts, at most 12 starts/day. Extra viewers observe the same run. Scheduler work is separate and bounded by its finite editorial calendar.
- Each mutation can scan up to the fixed record caps; caps describe records, not all storage bytes, audit history, transaction logs, or backups. Profile names/bios and contribution lengths are bounded. Retention is not a guarantee of permanent storage for guest posts.

No LLM calls or external network requests run on the cluster. Scheduled text is deterministic and reviewed in `lib/editorial.js`. The scheduler ends naturally when December’s planned actions are exhausted; manual live demos remain available with their budget. No user impersonation is offered: choosing a fictional viewpoint is read-only.

## Local verification

`INCLUDE_DRAFTS=1 npm run dev`, `npm test`, `npm run test:integration`, `node scripts/weekend-integration.mjs`, and browser verification at desktop/mobile sizes. Never point the test harness at the public cluster. Only the combined allowlisted hub is packaged; publication remains explicit in `hub/days.json`.

## Verified locally — December 4, 2026

The repository suite passed 54 tests, including full-thread retention, schedule ordering/source availability, stable pagination, URL validation, and daily-frame structure. Weekend integration verified 30 fictional profiles, no future seed entries, private tables, Blob delivery, guest authorization, posts, comments, likes, reshares, follows, native SSE, and cascading deletion. Two concurrent live-start requests shared one session; two workers produced exactly 20 scheduled live actions and stopped. Browser checks covered guest creation, a photo post, a reply, and a reaction appearing in a second reader. Guest identity, contributions, and Blob delivery survived a local server restart. Desktop and 390-pixel phone layouts were inspected. No Fabric deployment or production-scale verification was performed.

Use `LIVE_CHECK=1 npm run test:weekend` to include the roughly one-minute shared-session completion check. It consumes one of the local daily session allowances.
