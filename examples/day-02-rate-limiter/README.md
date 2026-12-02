# Day 2 — Headroom: a per-key rate limiter

[DevMax challenge](https://www.devmaxx.dev/advent/day/2) · [Live playground](https://2026.devmaxx-advent.harperfabric.com/day/2/)

The challenge: scrapers are hammering a public API, and paying customers should retain their own allowance. Headroom lets you send real requests, trigger HTTP 429, watch tokens replenish, and compare three independent demo API keys. Choose a client and set its request queue, capacity, and refill rate directly in the visual.

## What this validates on Harper

One application serves the interface, stores private per-key bucket records, and makes the admission decision. No separate cache, database service, or gateway is used. Each attempt takes `Bucket.lock(id)` inside a transaction, refills using elapsed server time, spends one token if available, and persists the result. This deliberately uses a record lock, not a CRDT counter: concurrent admission needs a serialized read/decide/write operation.

Everyday and scraper keys have capacity 5 and refill 1 token/second. Paid keys have capacity 10 and refill 2/second. These are demonstrative policies, not performance claims. A request costs one token. Responses include `X-RateLimit-Limit`, `X-RateLimit-Remaining`, and, for 429, `Retry-After` in whole seconds. The interface estimates refill between server snapshots every five seconds; receipts reflect actual responses.

## Run and test

From the repository root, `npm run dev` uses application port **10426** and operations port **10425**. Run `npm test`, `npm run test:integration`, and `node scripts/day02-integration.mjs`. Set `TEST_BASE_URL` and `TEST_SECOND_NODE` to test concurrent admission through two Fabric nodes. The integration check permits only the initial capacity plus elapsed refill, verifies durable totals, key isolation, refill, malformed input, and private table access.

## API and boundaries

- `POST /day/2/api/session` with `{}` creates a one-hour sandbox and returns a random 192-bit session capability.
- `POST /day/2/api/request` with `{session,key}` exercises a bucket (`free`, `paid`, or `scraper`).
- `POST /day/2/api/state` with `{session}` returns those three bucket snapshots; it never spends tokens.

The capability is kept in tab session storage and sent in JSON bodies, not URLs. No real API credentials, IPs, or visitor identities are stored. Tables are private and expire after one hour of inactivity; an explicit expiration also caps each sandbox's lifetime at one hour. Session creation has a shared locked quota (60/minute, 1,000/day), in addition to ingress guards. Requests are limited at ingress separately from page loads. UI traffic is bounded to 100 requests per action; receipts retain only 60 entries. The public test endpoint runs no costly downstream operation.

## Distributed tradeoffs

Fabric must enable cluster record locks and a lock home map for `advent_day02`. For this deployment the new database initially returned `LOCK_UNAVAILABLE`; an administrator applied a home map containing both existing nodes using `record_lock_apply_homes`. If the operation returns `staged`, wait its full `retryAfterMs`, then repeat the same generation with `drained: true`. Never bypass that safety drain. On a replicated table, this serializes admission for one key across nodes; different keys do not share that lock. Failure to acquire the lock fails closed, with an error rather than an admission. Do not silently fall back to a node-local lock. A regional partition can reduce availability. A single hot key is deliberately serialized and may incur a cross-region round trip. Server clock skew can affect refill timing; backwards movement is clamped, but this is not a clock-synchronization solution. This is not a global capacity limiter, production API-key authentication system, or a DDoS service.

[Harper cluster record-lock documentation](https://docs.harper.fast/reference/v5/replication/overview)

Deploy the combined `advent-hub` package using `npm run package`. This day stays under `/day/2/` and uses the separate `advent_day02` database.

## Visual traffic playground

The visual has three directly editable areas: requests to send (1–100), request capacity (1–100), and refill rate (1–20 per second). Capacity and refill save automatically after a short pause and refill only the selected client's bucket while preserving totals. Sending waits for server confirmation. Each client retains its own policy.

Capacity supports direct entry with symmetric −10/−5/+5/+10 controls. Release supports an immediate burst (up to 20 network requests in flight) or 1–50 requests/second, with visual spacing previews. Refill has matching presets and a custom value.

Small mint circles are queued requests. Larger gray circles are capacity tokens. An admitted request picks up a gray token and moves right; a limited request drops into failures. Interrupted requests appear amber and are counted separately. All admitted requests remain visible in a compact block with their token rings. Counts include every completed request in the run. The failure display also keeps at most 24 dots. Queue edits start a fresh visual run; session totals remain in the client selector and summary. At most 20 real requests are in flight. Paced release allows refill during a run, so admissions can exceed initial capacity.

The selected client’s refill animation and token availability estimate time-based refill between server snapshots. Responses determine admissions. Reduced-motion preferences skip travel animation.

`POST /day/2/api/configure` accepts `{session,key,capacity,rate}`. Five denials in a fixed ten-second window (starting with that key’s first request in the window) write a pressure marker on its private bucket. `/day/2/api/alerts` authenticates with the session in the first WebSocket message, never in its URL; it streams only that sandbox’s new pressure alerts from Harper table subscriptions. Streams expire after a minute and reconnect; events missed while disconnected are not replayed. No external notification is sent. The server limits live connections, handshake time, and connection attempts; public ingress protections remain independent of adjustable bucket settings.

Run `node scripts/day02-playground-check.mjs` to verify bounded settings, preserved totals, independent policies, WebSocket delivery, and visitor isolation. Set `TEST_BASE_URL` and `TEST_SECOND_NODE` to test between Fabric nodes.

## Public demo safeguards

The adjustable token bucket is separate from the demo’s ingress safeguards: 300 attempts per connection per minute and 3,000 per worker per minute, with 48 concurrent demo requests per worker. These protections remain enabled. Green means admitted; pink means the configured bucket was empty; yellow means a request was interrupted by a demo safeguard, an expired sandbox, or a network/server error. A safeguard response displays its actual explanation and Retry-After countdown. The browser stops launching the rest of that run; unsent requests are not miscounted as failures. In-flight requests may still finish. No requests are automatically retried.
