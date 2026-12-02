# Day 01 — Shortwave

A campaign URL shortener with a live click dashboard, built on Harper. Create a public demo link, follow it, and watch recorded activity arrive in another browser.

**Deployment status:** [live on Fabric](https://2026.devmaxx-advent.harperfabric.com/day/1/), verified on 2026-12-01.

## What it demonstrates

Harper hosts the interface, executes redirect/application logic, persists links and click events, and streams changes through native subscriptions. Fabric can deploy the same application on Harper Pro. This example does not claim a measured multi-region throughput or failover result.

```mermaid
flowchart LR
  Owner[Visitor creates link] --> API[Harper resources]
  Visitor[Visitor follows short link] --> API
  API --> DB[(Harper tables)]
  API --> Destination[302 destination redirect]
  DB --> SSE[Native subscriptions / SSE]
  SSE --> Dashboard[Live dashboard]
```

Application code owns validation, usage admission, random code generation, redirect behavior, and dashboard aggregation. There is no separate application server, database service, or message broker. Optional Google Fonts are a presentation-only external request; system font fallbacks work offline.

## Run locally

From the repository root:

```sh
npm ci
npm run dev
```

Use Node.js 24+; the tested runtime dependency is Harper 5.4.3. Ports 10425 and 10426 must be free. The script creates a repository-local Harper instance with two workers and persistent state under `.harper/`; it does not use your normal Harper data directory. The local setup is for development only, not a public server.

Open http://localhost:10426/day/1/. The calendar lives at http://localhost:10426/. No key or account is required. Enter a link name and destination URL. Restarting preserves application data and quota counters. Restart this command after source changes; it intentionally uses Harper’s `run` mode without the shared debugger port.

The local bootstrap includes a guarded workaround for Harper 5.4.3 detecting another global installation: it initializes only an empty repository-local database directory, using the pinned installer. It never resets an existing database.

Create a campaign pointing to an allowed public HTTPS URL, copy its short link, and follow that link from a second browser. Campaign totals update through a read-only WebSocket; charts use a separate SSE signal and refresh once a minute. Both streams pause in background tabs. Other visitors’ new links appear on the next dashboard refresh. Returning to the tab immediately reconciles lifetime totals.

## Data and endpoints

Tables are isolated in the `advent_day01` database and are not exported as public CRUD endpoints.

- `ShortLink`: code, campaign, destination, creation time.
- `ClickEvent`: random event ID, link ID, time. No IP address, user agent, or referrer is stored by application code. Infrastructure access logs are a separate concern.

| Route | Behavior |
| --- | --- |
| `POST /day/1/api/links` | Public creation; shared 120/minute, 2,000/hour, 10,000/day caps; HTTP 429 with Retry-After when full |
| `GET /:code` | Seven-character root short link: record an event, then return a non-cacheable 302 |
| `GET /day/1/r/:id` | Preserved legacy route with identical click behavior |
| `GET /day/1/api/dashboard` | Public campaign metadata and last-24-hour activity |
| `GET /day/1/api/click-events` | SSE invalidation signals from native click subscriptions |
| `GET /day/1/api/link-events` | SSE invalidation signals from native link subscriptions |

Dashboard data is intentionally public: do not put private destinations, secret URL parameters, or confidential campaign names into this demo. Only HTTPS URLs without embedded credentials, using standard ports and the demo host allowlist or exact reviewed Alex’s picks destinations, are accepted. Destination content is not fetched or assessed by the server.

## Design decisions

Each redirect adds an event rather than updating a shared counter. New link codes contain seven cryptographically random, case-sensitive letters/digits (62^7 possible codes). Creation checks for an existing record and retries collisions while holding the shared quota lock through commit, so concurrent creators cannot overwrite a link. Reserved root names are skipped. After 20 failed candidates, creation fails with 503. All writers must use this locked creation path. Codes identify public links; they are not secrets or access tokens.

A click means a GET request handled by this service, not a unique human or confirmed arrival at the destination. Bots, previews, retries, and repeat visits count. Event persistence is on the redirect path: if storage fails, the redirect fails rather than silently discarding analytics. This is a deliberate Day 1 tradeoff.

The dashboard shows the newest 200 campaigns and at most 10,000 click events from the past 24 hours, with an explicit capped-data message. Click events expire after seven days and links after 30 days; the 24-hour display window is separate. Native table expiration does not control audit logs or backups. At higher volume, consider aggregated time buckets, pagination, and broader abuse controls. No load or scale claims are made by this demo.

## Verify

With the local server running:

```sh
npm test
npm run test:integration
npm run test:security
```

Verified locally on 2026-12-01 with Node.js 24.20.0, Harper 5.4.3, RocksDB, two worker threads: authorization/validation tests and the complete integration check passed (40 simultaneous requests, 40 recorded clicks, SSE delivery). Link and event persistence across a restart and HEAD requests without added clicks also passed. This is a correctness check, not a throughput benchmark.

The integration check creates a clearly named test campaign and 40 real recorded requests. It verifies usage admission, rejected schemes, missing links, redirect destination and no-cache headers, exact click counts under concurrent requests, SSE delivery, and absence of raw table routes. It leaves its data for inspection. Run against a disposable demo instance, not a production campaign service.

Restart persistence can be checked by stopping/restarting `npm run dev` and reopening the test link/dashboard. A successful local check is not a Fabric multi-region verification.

## Deploy to Fabric

Day 1 is included in the combined `advent-hub` application. Follow the [repository deployment guide](../../README.md#deploy-to-fabric). Use the same cluster and component for every day; do not deploy this folder as an additional root application.

The public demo lives at `/day/1/`, its API and SSE routes at `/day/1/api/*`, and new short links directly at `/:code` through a hub-owned route. Existing `/day/1/r/:id` links continue to work. Existing `/r/:id` links are preserved through a compatibility redirect. Data remains in `advent_day01`; moving the interface does not reset it. No owner secret is used.

## A 30-second demonstration

1. Show the empty dashboard and create a campaign.
2. Copy the generated short link and open it in another browser.
3. Return to the dashboard: show the live event and updated count.
4. Explain that each click is an independent record; there is no shared counter to race.
5. Link to this example and state the test conditions, without extrapolating to untested traffic.

## Inspiration

Independent companion build for [Devmaxx Advent of System Design](https://www.devmaxx.dev/advent). Visit Devmaxx for the original exercises. No quiz questions or answers are reproduced.

## Public demo limits

Creation is open to everyone. A transaction takes a lock on the single private `CreationQuota` record, checks fixed UTC-aligned minute/hour/day counters, and writes quota usage with the new link. Limits are 120/minute, 2,000/hour, 10,000/day across the entire demo, not per visitor. Requests can burst around window boundaries; this is not a sliding-window limiter. Persistent quota records contain no IP address or browser identifier. The separate per-worker HTTP guard retains ephemeral salted address hashes for one minute.

An invalid URL does not consume quota. Lock contention or storage errors fail closed. Fabric cluster-wide locks must remain enabled. A local concurrent check admitted nine additional creations after an earlier successful request and rejected three with HTTP 429 and a positive Retry-After. Additional redirect/dashboard budgets, per-worker HTTP/SSE ceilings, body size/deadline limits, security headers, and native retention help bound demo usage. See [SECURITY.md](../../SECURITY.md) for responsible reporting and limitations. These controls do not prevent someone from exhausting a shared allowance. Allowed destination hosts are not a guarantee of safe content.

Public creation was verified on Fabric on 2026-12-01: a 12-request concurrent burst admitted 10 and rejected two with HTTP 429 and Retry-After. The public integration suite also passed.

### Country activity

The live dashboard groups recorded clicks by approximate country. Harper looks up its transport client address in the bundled DB-IP Country Lite database, locally; no visitor IP is stored or sent to a geolocation API. Only the country code is retained on click events. Public recent events do not expose country per click. Unknown and historical locations remain Unknown. VPNs and proxies can affect the estimate; this is not a count of unique visitors.

Database attribution, release and update instructions are in `lib/geo/NOTICE.txt`. The database is packaged as private application data, never as a web asset. The deployed `mmdb-lib` dependency is pinned with a lockfile.

Operators may set a ShortLink's private `archived` field to true using the authenticated Operations API. Archived campaigns and their clicks disappear from public dashboard totals and lists; redirects keep working. Set it back to false to restore visibility. Archive verification campaigns after live checks. Do not run the bulk integration suite against a public demo while visitors are using it; use the isolated local instance.

The chart batches automatic refreshes to once a minute, retains its live event connection between refreshes, and backs off for at least a minute after connection failures or rate limits. Manual refresh and successful creation can refresh sooner. Navigation throttling returns a self-contained Build Season page with the limiting budget and local reset time; API clients retain JSON and Retry-After. The retry page checks once a minute, without submitting forms again.

### Traffic budgets

Known pages, scripts, styles and logo assets do not consume the application's action rate limits. Unknown paths remain guarded. POST requests have a separate per-worker allowance of 120 attempts per connection/minute and 600 total/minute; successful creations additionally share the persistent cluster-wide creation limits above. Dashboard and event reads have their own 600/connection/minute and 6,000/worker/minute allowance. Redirects and other requests have 300/connection/minute and 3,000/worker/minute, plus a persistent redirect budget of 3,000/minute and 100,000/day across the cluster. These are abuse-protection settings, not measured capacity guarantees.

Static delivery, reads and writes do not share a concurrency pool. Dashboard aggregations are coalesced and cached in each worker for five seconds; reads no longer write a quota record. Successful local creation invalidates that worker's cache. Other workers and click changes converge within five seconds. Event streams retain their independent connection cap and the frontend falls back to minute refreshes. Country and archived-campaign filtering also apply to cached results.

Alex’s picks are personal demonstration campaigns entered through the public form, not independent visitor endorsements. Verification clicks are real redirect requests; no visitor identities or locations are fabricated. The existing campaign table includes these alongside visitor-created links.

Campaign rows show cumulative clicks for the lifetime of the link, plus the actual creation date in the viewer’s timezone. A private ClickTotal counter is updated with an atomic CRDT increment in the same transaction as each new click; it outlives the raw seven-day event window and expires after 31 days of inactivity. Existing links are migrated once from retained events (all 120 demonstration links were created within that window). The chart, countries, and headline metrics remain a 24-hour view. Rows use a stable mixed order with Harper destinations last; creation timestamps are never rewritten for presentation.

Campaign totals use a dedicated read-only WebSocket at `/day/1/api/live-totals`. Harper subscriptions deliver absolute totals after native CRDT increments, including replicated updates. Only the campaign ID and total are sent; archived links are excluded. The handshake allows known demo origins only and has its own rate limit; streams share the existing per-worker connection cap and 60-second lifetime. Incoming messages are not commands and close the subscription. The chart continues using minute-batched SSE refreshes.

Returning to the tab reconciles totals immediately through uncached `/day/1/api/totals`, then again after two seconds for replication. A ten-second lightweight fallback catches missed signals; rate-limit backoff is respected. Delayed snapshots cannot decrease a displayed lifetime total. Creation timestamps remain the actual timestamps.
