# Dispatch — Day 8: dinner rush

Local development: `npm run dev`, then `/day/8/` on app port 10426 (management 10425). Use repository-local `.harper/` data.

Start dinner rush to enqueue 36 fictional order-pickup updates. Each order has its own ID; the customer view follows order #1042. Send a driver access request while routine orders continue through four bounded routine processing slots. A customer can acknowledge the current delivered request with “I’m coming down”; the saved acknowledgement updates both screens. Resubmitting the same event preserves both the original notification and its acknowledgement.

One private, expiring Harper record per demo holds at most 120 jobs and inbox entries. Routine admission is capped at 108, reserving 12 places for urgent work. Record locks serialize each session; five-second claims recover interrupted work. Routine claims are capped at four in flight per session, with a 400 ms minimum between admission batches. Urgent work retains its own single slot. The existing 400 ms worker scan and simulated 150 ms provider delay remain unchanged; measured elapsed time depends on worker scheduling and storage. This bounded teaching model makes completion and inbox insertion atomic; it is not a production-scale queue or throughput benchmark. The background processor works without a connected browser; subscriptions trigger authoritative snapshot reads.

Owner, read-only reader, and customer credentials are distinct random capabilities, stored as hashes. Customer and reader snapshots filter to the selected order on the server. Only the owner controls processing and creates jobs. The customer may only acknowledge the current delivered access request; read-only credentials cannot acknowledge. Credentials travel in link fragments, are removed on arrival and retained in browser storage, and are sent in a header, never an API URL. Sessions expire after one hour; raw tables are private. Legacy campaign actions and legacy reader links are retained for short-lived compatibility.

No actual driver, SMS, or push service is contacted. Provider latency and temporary failures are simulated. Stored jobs, acknowledgements, retries, and live inbox updates run on Harper; no external exactly-once delivery guarantee is claimed.

Validate with `npm test`, `npm run test:integration`, and `node scripts/day08-integration.mjs`. The walkthrough is extracted from source during hub assembly. All routes/assets remain under `/day/8/`, data under `advent_day08`, and any eventual deployment must use the allowlisted combined `advent-hub` package. This change is for local review first.

## Session ownership on Fabric

US Central owns all session decisions. West relays the session API over HTTPS and never takes over writes. Node-scoped record locks serialize the owner’s workers. Replication still copies records to West. If the owner cannot be reached, requests fail closed. Restore cluster lock history before considering multiple writers again.
