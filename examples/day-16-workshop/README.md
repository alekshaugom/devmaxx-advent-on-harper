# Day 16 — Santa’s Workshop

A browser-simulated toy factory connected to a real, bounded Harper metrics pipeline. Application: `/day/16/`, database `advent_day16`.

## Experience

Fabric → cutting → stitching → stuffing → boxing; logs → milling → component cutting → assembly → boxing. Both lines feed one wrapper. Each queue holds 24 toy kits. Machines have speed, heat, cooling, backpressure, deterministic defect accumulation, jams and repair. Three cooling connections impose a shared budget. Fill an untimed order of 60 bears and 40 wooden toys; continue experimenting afterwards.

`web/model.js` is explicitly browser simulation, not physical factory telemetry. `web/scene.js` draws that model. No counts are derived from animation. Hidden tabs pause factory dynamics and sampling. One frame/second contains nine fixed machines and six numeric metrics (54 series). Cumulative output/reject counters are shown as counts or differenced for rates, never summed as gauge rollups.

Each kit retains its identity through machine work, conveyor travel and waiting queues. Machines animate entry, transformation and exit from actual work progress: blank fabric is stencil-cut into two separate panels that become sewn flat shells, then stuffed bears; logs become boards and loose components laid along the belt; the assembler lifts and places each component in sequence. Travel takes simulated time, and downstream machines cannot claim a kit until it arrives. A stopped machine freezes its workpiece; a full downstream queue holds the upstream output. Speeds are deliberately slow enough to follow individual kits, not representative of production throughput. `web/floor-controls.js` anchors accessible drag dials, keyboard speed controls, pause/repair and cooling buttons directly to each illustrated station; these update the same model used for telemetry.

## Actual Harper work

`resources.js` validates same-origin authenticated requests and persists ingestion before acknowledging it. A background scan, independent of HTTP reads, processes committed records under shared locks. `lib/pipeline.js` handles immutable sequence receipts, duplicate/conflict checks, persistent log, raw points, checkpoints, and minute/hour count/sum/min/max aggregates by collection timestamp. Late arrivals update their original buckets. The fault control commits saved points and rollups without advancing the checkpoint, pauses six seconds, then replays. Saved markers prevent duplicate aggregate effects.

Dashboard updates poll saved Harper state every two seconds; this is not SSE or native push. Snapshot round-trip timing is measured in the browser, not a database query benchmark. The application represents log and store as logical stages in one private per-shift record: useful for transactional inspection, deliberately not a scalable log implementation. Storage failure affects both. It does not establish Kafka-equivalent durability, millions of points/second, or distributed failover. The live smoke check verifies ingestion, saved readings, retry protection and rollups on Fabric; it does not establish production throughput or failover guarantees.

## Bounds and recovery

Each tab has a private random credential in sessionStorage; Harper uses its SHA-256 hash as record ID. Session storage also retains the simulated factory, sequence and 120-frame unsent buffer across reloads. Closing the tab may lose pending readings. Overflow drops *new* frames and increments visible loss. In-flight frames remain unchanged until acknowledgement; retries are safe. Server admission rejects full queues rather than acknowledging data it cannot retain.

One shift: one hour expiry, 1,800 accepted frames, 300 pending frames, 120 recent raw frames, bounded minute/hour rollups, 16 event messages. At most 20 concurrent starts and 100 daily starts. Fixed machine IDs and metric names prevent arbitrary cardinality; the cardinality control is a labeled memory model, not real index allocation. The worker capacity choices are a pedagogical throttle, not a CPU benchmark. The server gate limits ingestion to two new batches per second. Replays of identical frames do not consume new admission capacity.

Run with `INCLUDE_DRAFTS=1 npm run dev`. Use only app port 10426 and management port 10425, repository-local `.harper/`, and no shared debugger. Test with `npm test`, `npm run test:integration`, and `node scripts/day16-integration.mjs`. The source walkthrough is generated from the files in this example, including the simulation model, not a separate illustrative implementation.

Expired sessions are identified beside the live readings. Reconnect starts a new metric history and clears the expired session’s unsent buffer while keeping factory progress. All browser API requests use `cache: "no-store"` so a cached HTTP 410 cannot mask a newly created session.
