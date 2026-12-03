# Day 3 — Fresh enough

Published in the combined `advent-hub` package at `/day/3/`. For local development, run `npm run dev`, then open http://localhost:10426/day/3/.

Three product pages are rendered from data snapshots. `ProductOrigin` is authoritative; `PageCache.sourcedFrom()` reads that table through an instrumented source adapter. `CacheSession` keeps each visitor's TTL/delay settings and `OriginVisit` records actual adapter calls. All are private in `advent_day03`.

Direct reads bypass PageCache but retain Harper's normal storage behavior. This demo does not inspect internal storage-cache hit rates. Optional 250/800 ms latency simulates a remote origin; zero is the default. `readMs` measures only ProductOrigin.get; server path time includes instrumentation, and browser round-trip time includes HTTP. None is a throughput benchmark.

Native context.expiresAt sets each fill's TTL (3/10/30 seconds). The source allows stale-while-revalidate; blocking TTL requests use mustRevalidate. Expired entries are retained for 120 seconds before eviction. Invalidation uses PageCache.invalidate. Inspection uses onlyIfCached and never causes a fill. Background polling displays cache changes without changing the browser's last received page.

The animation is a slowed replay of actual response disposition, not a live trace of CPU/network activity. `loadedFromSource` identifies source fetches; newly filled responses received without that flag are labeled shared (timestamp inference), not guaranteed instant hits. OriginVisit provides independent fetch counts. SWR's stale response and background fill are separate operations. Multiple cold requests use Harper's native coalescing; no application Map or locking substitutes for it. Distributed behavior is not established by this local demo.

Each session expires after one hour. UI runs are bounded to 10 requests; ingress safeguards apply. The inspector displays at most 1,000 origin visits and labels a capped count. Public table routes remain private. TTL/delay changes start a new sandbox; strategy changes preserve the cache. Browser/CDN HTML caching is disabled on APIs; this is application data/page-snapshot caching.

Verification: npm test, npm run test:integration, node scripts/day03-integration.mjs. Run against this project's isolated local Harper ports 10426 / 10425 only.

## Verified locally

On Harper 5.4.3 with two local HTTP workers: 12 concurrent cold reads of one page shared one origin fetch; fresh reads made no additional fetch; TTL expiration, explicit invalidation, and background refresh returned the expected versions. All 35 unit tests, the hub/Day 1 integration check, Day 2 integration check, Day 3 integration check, and security check passed. An initial hub global-count assertion failed before restart; the per-link 40-event checks passed, and the complete hub check passed after restart. No Day 1 application changes were made.

Documentation: https://docs.harper.fast/reference/v5/resources/resource-api and https://docs.harper.fast/reference/v5/database/schema . The local implementation was also checked against the installed 5.4.3 source.

The browser column is a scrollable set of three product cards, each with its own single-request and 10-request actions. Selecting a cache entry scrolls to its product card. All product illustrations are generated 3D-style raster images with transparent backgrounds, using the headphones as the style reference.

## Active cache modes

`push-update` and `push-invalidate` bind a session to an origin-table subscription consumed by `PageCache.sourcedFrom`. The sale handler only patches ProductOrigin; it does not write or invalidate PageCache. The subscriber emits native `put` or `invalidate` events and records CachePush notifications separately from OriginVisit request-adapter fetches. Table notifications are materialized as complete origin records before propagation.

These modes have no freshness TTL; entries expire at the one-hour session deadline for cleanup. Changing active policy starts a new session. The browser retains its last requested response, while inspection polling displays cache changes and replays observed source events. Polling neither delivers nor drives cache updates. This is event-driven propagation, not a cross-table atomic-write guarantee.

Integration checks verify both policies remain fresh beyond the selected passive TTL, react to origin changes without client reads, and differ on the next read: push update is a hit without another origin-adapter fetch, whereas push invalidation requires a fill.
