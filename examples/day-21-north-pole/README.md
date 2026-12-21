# Day 21 · Santa’s Workshop

Day 21 and Day 16 (including /day/16/live/) show the same selected workshop. The private experiment lives at /day/16/sandbox/. The first state read stays on the receiving node. The browser remembers the response region using session storage and a session cookie. An explicit workshop link takes priority. Old order links open Central.

Central owns the original floor record. West owns floor-west. Both use advent_day21. Only the owning node updates a given record. Each runs its clock on application worker zero. Node-scoped record locks serialize requests with ticks. The saved cursor prevents duplicate steps. A request landing at the other region is forwarded once. A failed relay never starts a substitute shift. Local development simulates both keys on one node.

The toy queue is sorted by due time with a stable ID tie-break, capped at 40 ordinary active toys plus one 18-toy rush. The shift retains 90 closed toys and 14 events. Orders made up to one hour ahead survive closed browsers. Recurring rushes sleep after recent visitors leave. A long server outage skips simulated time, expires ownership and counts lateness against wall time.

Each job represents a toy, each claim has a generation. The simulation admits a kit once and the wrapper stages it until a current claim can post its delivery. This protects local simulated effects only. External dispatch would need a durable idempotency key at the receiving service. Workers, faults, production speeds and costs are game mechanics.

Each active tick processes the previous telemetry frame and appends one new sample. Day 16's pipeline runs inside the same transaction with a 30-sample view and bounded receipts. No private shift credentials cross into this view. The public controls affect everyone. No external jobs or user-supplied code execute.
