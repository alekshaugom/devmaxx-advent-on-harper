# Pulse · Day 20

Open [Pulse locally](http://localhost:10426/day/20/) with the hub running. The calendar stays on Planned even with drafts enabled. The combined archive includes this single unlisted preview. Anyone with its URL can access it.

Choose **Highlight my activity**, then open Snowflake Factory in another tab and generate an ID. The feed shows the day, action, handler region, HTTP status and handler duration. Replay a row with the arrow. The map draws paths from estimated US states to the entry node. The viewer’s estimate is attached to their own stream. Locally only the local node is active. **Test local node** writes a marker and reads it back from the same database.

## Approximate locations

Pulse converts the transport address to a state inside the worker with a private [DB-IP City Lite](https://db-ip.com/db/download/ip-to-city-lite) index. No external location service is called. The cache holds up to 64 blocks of public ranges per worker. Only state codes go into sampled events and expiring tab records. Location is approximate, especially for VPNs and mobile networks. The map covers the contiguous US. Unknown origins remain visible in the feed.

See lib/NOTICE.txt for attribution and refresh instructions. Run the builder outside the release workflow. Commit only the derived index, never the source CSV.

## How it works

- The assembled hub enables an optional observer in the shared request handler. Only page requests and selected routes and action names from the allowlist qualify. Status is the handler response, not proof of a successful business operation. The internal relay hint suppresses duplicate observations on forwarded requests. It only affects telemetry. Static assets, dashboards' routine polling, Day 20 requests and Fabric operations are excluded. Update the allowlist for new days.
- Day 17 identifies its shared Commonroom requests with an optional display hint. Day 18 reports edit, version and discussion actions over WebSocket or HTTP. Day 19 reports game starts and finishes. Partition refreshes, pointer movement, document polling and intermediate score updates are excluded.
- Each busy worker buffers up to 32 detailed samples per 750 ms batch and keeps totals for the remaining requests. It asynchronously writes a private batch, expiring after 90 seconds, to share observations across workers and regions. Idle workers write no request batches. A failed batch is dropped. Tab heartbeats are separate writes. These writes add some replication traffic even with no viewer.
- The dashboard shares one snapshot per serving worker for about a second while viewed. Each snapshot reads up to 512 indexed batches from the past minute and 501 recent tab rows, showing up to 500 tabs and the latest 48 events. SSE streams send new detail and current totals once per second. Each worker accepts up to 48 streams, which renew after 90 seconds. Sampling, clock skew, delayed replication and observer failures can affect the numbers. Timings exclude browser rendering and network transfer.
- A visible daily page sends a random per-document identifier at most once every 10 seconds, normally every 25 seconds. Its hash is stored for up to 80 seconds. Presence counts tabs seen in 65 seconds, including recently closed ones. A separate opt-in host-only HttpOnly cookie lasts 30 minutes. Its hash is restricted to private samples. Each stream receives only a personalized boolean. No request bodies, URLs, IPs, user IDs or cookie values enter the feed.
- The probe writes a UUID in a private 60-second table and asks the fixed opposite host to read it. The server checks the marker ID, source and responding region before showing confirmation. Six attempts are allowed with a shared network deadline. A miss is inconclusive. Observation time starts after the local write and includes retries and network overhead. It does not measure raw replication latency or prove failover or global consistency.
- The contiguous US graphic uses simplified [US Atlas](https://github.com/topojson/us-atlas) state outlines from the 2017 US Census cartographic boundaries, projected with Albers USA. No external tile requests are made.

## Local verification

Check 10425 and 10426 and confirm ownership, command, working directory and repository-local data before restarting any listener. Use `npm run dev` with the repository's existing local settings. Run `npm test`, `npm run test:integration` and `node scripts/day20-integration.mjs`. The last check is pinned to localhost. It opens 20 streams, generates one real Day 11 ID, checks presence, compares event IDs and verifies that exactly one viewer gets the highlight. This is a functional concurrency check, not a sustained capacity benchmark.

## Unlisted Fabric rehearsal

The packager allowlists Day 20 by number, source directory and the unlisted flag. Other planned days are excluded from release. Remove the flag to withdraw this preview or mark the day published after verification to link it from the calendar. Keep the previous verified archive for rollback.

Deploy only the combined hub via the existing rolling release workflow. Verify the calendar has a null href and no preview flag, both calendar filters omit the link, and /status still belongs to Fabric. Check the direct route on each node, run a probe in each direction and verify the same marker is visible in the other region. Confirm each region sees activity from the other. The shared hostname can route requests to either node. Use the individual node hosts to guarantee direction.

Compare baseline and viewer traffic before making capacity claims. Watch response time, errors, CPU, memory and replication load. The local 20-stream check does not measure production capacity.
