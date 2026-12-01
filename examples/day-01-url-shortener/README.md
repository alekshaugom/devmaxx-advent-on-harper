# Day 01 — Shortwave

A campaign URL shortener with a live click dashboard, built on Harper. Create an owner-managed link, follow it, and watch recorded activity arrive in another browser.

**Deployment status:** [live on Fabric](https://2026.devmaxx-advent.harperfabric.com/day/1/), verified on 2026-12-01.

## What it demonstrates

Harper hosts the interface, executes redirect/application logic, persists links and click events, and streams changes through native subscriptions. Fabric can deploy the same application on Harper Pro. This example does not claim a measured multi-region throughput or failover result.

```mermaid
flowchart LR
  Owner[Owner creates link] --> API[Harper resources]
  Visitor[Visitor follows short link] --> API
  API --> DB[(Harper tables)]
  API --> Destination[302 destination redirect]
  DB --> SSE[Native subscriptions / SSE]
  SSE --> Dashboard[Live dashboard]
```

Application code owns validation, owner authorization, random code generation, redirect behavior, and dashboard aggregation. There is no separate application server, database service, or message broker. Optional Google Fonts are a presentation-only external request; system font fallbacks work offline.

## Run locally

From the repository root:

```sh
npm ci
npm run dev
```

Use Node.js 24+; the tested runtime dependency is Harper 5.4.3. Ports 10425 and 10426 must be free. The script creates a repository-local Harper instance with two workers and persistent state under `.harper/`; it does not use your normal Harper data directory. The local setup is for development only, not a public server.

Open http://localhost:10426/day/1/. The calendar lives at http://localhost:10426/. Read `.harper/owner-key` locally and paste it into the Owner key field. Never include it in a screenshot, recording, Git commit, or social post. The browser does not persist the key in localStorage or cookies. Restarting preserves both the key and application data. Restart this command after source changes; it intentionally uses Harper’s `run` mode without the shared debugger port.

The local bootstrap includes a guarded workaround for Harper 5.4.3 detecting another global installation: it initializes only an empty repository-local database directory, using the pinned installer. It never resets an existing database.

Create a campaign pointing to a public HTTP(S) URL, copy its short link, and follow that link from a second browser. The dashboard will update from SSE signals. Reloads and reconnects fetch a full bounded snapshot; a 30-second reconciliation handles the rolling time window and missed signals.

## Data and endpoints

Tables are isolated in the `advent_day01` database and are not exported as public CRUD endpoints.

- `ShortLink`: code, campaign, destination, creation time.
- `ClickEvent`: random event ID, link ID, time. No IP address, user agent, or referrer is stored by application code. Infrastructure access logs are a separate concern.

| Route | Behavior |
| --- | --- |
| `POST /day/1/api/links` | Create with `x-owner-key`; fails closed if no strong owner key is configured |
| `GET /day/1/r/:id` | Record an event, then return a non-cacheable 302 |
| `GET /day/1/api/dashboard` | Public campaign metadata and last-24-hour activity |
| `GET /day/1/api/click-events` | SSE invalidation signals from native click subscriptions |
| `GET /day/1/api/link-events` | SSE invalidation signals from native link subscriptions |

Dashboard data is intentionally public: do not put private destinations, secret URL parameters, or confidential campaign names into this demo. Only HTTP(S) URLs without embedded credentials are accepted. Destination content is not fetched or assessed by the server.

## Design decisions

Each redirect adds an event rather than updating a shared counter. Random 128-bit link codes avoid coordinating a global ID sequence. Collision probability is negligible, not mathematically zero; this example does not offer custom aliases or strict collision reservation.

A click means a GET request handled by this service, not a unique human or confirmed arrival at the destination. Bots, previews, retries, and repeat visits count. Event persistence is on the redirect path: if storage fails, the redirect fails rather than silently discarding analytics. This is a deliberate Day 1 tradeoff.

The dashboard shows the newest 100 campaigns and at most 10,000 click events from the past 24 hours, with an explicit capped-data message. Events are retained until removed by the operator; the 24-hour display window is not a retention policy. At higher volume, add retention, aggregated time buckets, pagination, and admission limits. No load or scale claims are made by this demo.

## Verify

With the local server running:

```sh
npm test
npm run test:integration
```

Verified locally on 2026-12-01 with Node.js 24.20.0, Harper 5.4.3, RocksDB, two worker threads: authorization/validation tests and the complete integration check passed (40 simultaneous requests, 40 recorded clicks, SSE delivery). Link and event persistence across a restart and HEAD requests without added clicks also passed. This is a correctness check, not a throughput benchmark.

The integration check creates a clearly named test campaign and 40 real recorded requests. It verifies owner authorization, rejected schemes, missing links, redirect destination and no-cache headers, exact click counts under concurrent requests, SSE delivery, and absence of raw table routes. It leaves its data for inspection. Run against a disposable demo instance, not a production campaign service.

Restart persistence can be checked by stopping/restarting `npm run dev` and reopening the test link/dashboard. A successful local check is not a Fabric multi-region verification.

## Deploy to Fabric

Day 1 is included in the combined `advent-hub` application. Follow the [repository deployment guide](../../README.md#deploy-to-fabric). Use the same cluster and component for every day; do not deploy this folder as an additional root application.

The public demo lives at `/day/1/`, its API and SSE routes at `/day/1/api/*`, and its short links at `/day/1/r/:id`. Existing `/r/:id` links are preserved through a compatibility redirect. Data remains in `advent_day01`; moving the interface does not reset it. The Fabric owner secret is granted to `advent-hub`.

## A 30-second demonstration

1. Show the empty dashboard and create a campaign (keep the owner key masked).
2. Copy the generated short link and open it in another browser.
3. Return to the dashboard: show the live event and updated count.
4. Explain that each click is an independent record; there is no shared counter to race.
5. Link to this example and state the test conditions, without extrapolating to untested traffic.

## Inspiration

Independent companion build for [Devmaxx Advent of System Design](https://www.devmaxx.dev/advent). Visit Devmaxx for the original exercises. No quiz questions or answers are reproduced.

