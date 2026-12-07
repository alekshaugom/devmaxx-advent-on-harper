# Day 5 — Launch Control

A bounded architecture lab, not a stress test. Local URL: http://localhost:10426/day/5/.

Compare direct destination reads, a 15-second application-managed cache, and explicit invalidation on change. Default exploration allows 60 accepted redirect decisions, with a server-enforced burst of four and one request refilling every 1.8 seconds. The request button shows a donut countdown while refilling. A separate rejection demo allows 12 requests: eight accepted decisions and four deliberate admission rejections before cache lookup. Cache hits still persist click records and count toward the experiment allowance. Destinations are local pages, never arbitrary external endpoints. All accepted decisions persist a click before returning. The API returns JSON containing the 302/429 decision, so the browser can inspect it without navigating away; the API response itself is 200 on successful execution.

A guided sequence warms the copy, changes the destination after request three, and completes the run. TTL mode demonstrates stale reads; invalidation removes the copy in the destination-change transaction. State reconciliation counts actual persisted clicks. Native Harper subscriptions update a second window.

`advent_day05` is separate from Day 1. Runs, destinations and clicks expire after an hour. Mutations use a shared persistent budget (80/minute, 1,500/day UTC) and record locks. The hub adds separate HTTP admission. This teaching implementation serializes writes; it is not evidence of high throughput. Domain operation counts exclude budget/run metadata, subscription delivery, physical I/O, and dashboard reads. Handler milliseconds exclude commit and network time; RTT measures the browser request.

No asynchronous analytics implementation is claimed. A durable queue, retries, idempotency, and failure semantics are prerequisites for that extension.

Use `INCLUDE_DRAFTS=1 npm run dev` while the manifest is planned. Unit tests: `npm test`. End-to-end API tests: `node scripts/weekend-integration.mjs` against the isolated local Harper. No public cluster load is generated.

## Verified locally — December 4, 2026

Harper 5.4.3, Node 24.20.0, two local workers on 10425/10426. The 54-test repository suite, baseline integration suite, security suite, and weekend integration checks passed. Browser verification completed the TTL guided sequence: one destination read, seven cache hits, eight persisted clicks, four policy rejections, and stale version-one responses after the destination changed to version two. Direct and explicit-invalidation paths returned the current destination in API checks. Desktop and 390-pixel phone layouts use the established Build Season frame without horizontal overflow. No public cluster benchmark or deployment was performed.

## Control clarification — December 7, 2026

Fixed a frontend regression where busy-state rendering could restore the previous run’s strategy before the new-run request read the selector. Strategy selection now belongs to the next experiment and is preserved across subscription refreshes; the active strategy is labeled separately. Completion explains the selected experiment limit and offers another experiment. All action controls, including destination changes, stop for completed or expired runs. A local countdown distinguishes a fresh cached copy from an expired one without additional server requests. Rejected requests do not perform cache lookups, and direct mode deliberately bypasses the cache.

Regression checks execute the frontend’s actual event handlers through selection, live refresh, starting another run, completion, admission exhaustion, and expiry. Live API checks verify cold reads, cache hits, destination-change behavior, and a real 15-second expiration.
