# Day 21 · Santa’s Workshop

Operations at /day/21/ and the read-only monitor at /day/16/live/ share one simulation. /day/16/ retains its independent browser sandbox. The assembler resolves lib/shared.js to the same Day 16 code in the combined component.

One designated Harper node serializes a bounded document in advent_day21. West proxies API calls to Central. There is no automatic regional failover. A one-second timer and a persisted cursor coordinate logical workers across server threads. The toy queue is sorted by due time with a stable ID tie-break, capped at 40 ordinary active toys plus one 18-toy rush. The shift retains 90 closed toys and 14 events. Orders made up to one hour ahead survive closed browsers. Recurring rushes sleep after recent visitors leave. A long server outage skips simulated time, expires ownership and counts lateness against wall time.

Each job represents a toy, each claim has a generation. The simulation admits a kit once and the wrapper stages it until a current claim can post its delivery. This protects local simulated effects only. External dispatch would need a durable idempotency key at the receiving service. Workers, faults, production speeds and costs are game mechanics.

Each active tick processes the previous telemetry frame and appends one new sample. Day 16's pipeline runs inside the same transaction with a 30-sample view and bounded receipts. No private shift credentials cross into this view. The public controls affect everyone. No external jobs or user-supplied code execute.
