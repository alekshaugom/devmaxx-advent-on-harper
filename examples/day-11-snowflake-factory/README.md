# Day 11 · Snowflake Factory

Make a real time-sortable ID in Harper, see its exact deterministic snowflake, and explore isolated clock/sequence/worker failures. `/day/11/`, database `advent_day11`. Run `npm run dev` for local review.

## ID format and correctness scope

Version 1 is sign 0, 41 timestamp bits since 2026-01-01 UTC, 10 worker bits, 12 sequence bits. Decimal strings cross JSON; BigInt handles packing and ordering. IDs expose time and worker information and are not secrets or authorization tokens. Ordering is timestamp ordering, not a global causal order.

Three **logical** workers share this Harper database. Each request locks only the chosen worker record. It waits for a timestamp above that worker’s persisted high-water mark, generates at most 128 IDs without per-ID I/O, then atomically saves the high-water mark and twelve specimens before responding. Concurrent requests and restarts cannot reuse a committed bucket as long as that state is retained. Failed/ambiguous responses can leave gaps. Retries create new IDs, not the same batch. Independently committed workers may complete even if another worker fails.

This is NOT a multi-region lease service, and Harper replication is not assumed to provide a global lock. `lib/workers.js` permanently assigns workers 96–98 to the central Fabric node, 99–101 to the west node, and 0–2 to isolated local development. Identity comes from Harper’s `server.hostname`, never a request header. Unknown nodes fail closed. Each worker has its own durable record key, and only its owning node writes it. Never clone a node identity into an independent live database or reuse retired ranges. A replacement node needs a fresh range; retained state protects ordinary same-database process restarts. Restoring old state or deleting high-water records invalidates the uniqueness guarantee. No public reset or clock-control endpoint exists. Drift over 100 ms fails closed; small waits are bounded. Independent processes of the local Harper instance coordinate through its transaction/record locks.

POST `/day/11/api/generate` accepts only `{worker:0|1|2|"all",count:1|128}`. GET `/day/11/api/recent` returns at most 36 IDs. Tables are private. Shared ingress bounds bodies, concurrency and request rate. Storage is fixed at three records per assigned node (six on the current live cluster); browser gallery capped at 36. No identity, personal data or tracking required.

## Snowflakes: injective vector encoding

Each of the 41/10/12-bit fields is multiplied by an odd constant modulo its original power-of-two range. That operation is reversible. Each field is then split into chunks of at most three bits: 14 timestamp, 4 worker, 4 sequence. These 22 chunks control branch lengths at 22 separate radii along six identical arms. A different bit pattern must change a branch length at a known radius. This makes the exact SVG geometry injective over the supported 63-bit ID range, independently of metadata and color. Small thumbnail/raster images can look alike; this is not a promise of perceptual uniqueness. Mathematical art, not a physical ice-crystal simulation. The downloaded SVG includes the ID and dark background.

## Evidence

The generator records its CPU duration separately from persistence/coordination (transaction elapsed minus generation). Multi-worker totals sum worker durations and can exceed elapsed server time. The browser measures request/response round trip before rendering. Sample size and scope are displayed; no throughput extrapolation. Failure lab uses the same generator in the browser and synthetic timestamps, never the host clock. An imported ID is explicitly marked as inspected, not certified as factory-issued.

Tests: `npm test`, `npm run test:integration`, `node scripts/day11-integration.mjs`. Generator tests cover boundaries, overflow, rollback, restart coordination, input precision and an exhaustive sequence cycle of geometry encodings. Integration checks concurrent requests, persisted recent specimens, private tables, invalid requests, and exact ID decoding. Browser QA covers download, replay/inspect, failure scenarios, mobile, keyboard and reduced motion.

## Visible interaction

“Let it snow” replays all 384 IDs returned by Harper as falling crystals in an accessible dialog, with at most 80 active cached canvas sprites. Workers are interleaved. Pause, replay, Escape/Close, click-to-catch and a keyboard “Pick a snowflake” action are available. Reduced-motion preferences show a still collection; hiding the tab pauses animation. Animation duration is explicitly separate from generation performance.

The stationary main SVG interpolates only branch endpoints when a new ID arrives. The copy action sits below that crystal. Pasting an ID into the recreation panel draws it beside the reference crystal, in the same section; changing a field highlights its branches. SVG and canvas share exact branch coordinates.
