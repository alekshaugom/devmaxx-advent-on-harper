// Bounded live verification: one expiring demo, 36 routine updates and three urgent events.
import assert from "node:assert/strict";
const base = "https://2026.devmaxx-advent.harperfabric.com";
const nodes = [
  "https://1ir-us-central1-a-1.2026.devmaxx-advent.harperfabric.com",
  "https://4hw-us-west4-a-1.2026.devmaxx-advent.harperfabric.com",
];
async function request(host, path, key, body) {
  const r = await fetch(host + "/day/8/api/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      ...(key ? { "X-Dispatch-Key": key } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20000),
  });
  const value = await r.json();
  assert.equal(
    r.status,
    200,
    `${path}: ${r.status} ${value.title || value.message || ""}`,
  );
  return value;
}
const session = await request(nodes[0], "start", null, {});
const action = (host, input) =>
  request(host, "action", session.owner, { id: session.id, ...input });
const state = (host) => request(host, "state/" + session.id, session.owner);
async function until(predicate, timeout = 30000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const values = await Promise.all(nodes.map(state));
    if (values.every(predicate)) return values;
    await new Promise((r) => setTimeout(r, 700));
  }
  throw Error("Cross-node state did not converge");
}
// Allow asynchronous initial replication before exercising either node.
await new Promise((r) => setTimeout(r, 1500));
const rushStarted = Date.now();
await action(nodes[1], {
  action: "send",
  kind: "routine",
  eventId: "live-rush",
});
await Promise.all(
  Array.from({ length: 6 }, (_, i) =>
    action(nodes[i % 2], {
      action: "send",
      kind: "urgent",
      eventId: "live-urgent",
    }),
  ),
);
const priority = await until(
  (s) => s.duplicates === 5 && s.inbox.some((j) => j.id === "live-urgent-0"),
);
const completedRush = await until(
  (s) => s.inbox.filter((j) => j.kind === "routine").length === 36,
);
const urgent = completedRush[0].inbox.find((j) => j.id === "live-urgent-0");
const routine = completedRush[0].inbox.filter((j) => j.kind === "routine");
assert.ok(
  routine.some((j) => j.at > urgent.at),
  "Urgent request must arrive before the routine backlog completes",
);
assert.ok(completedRush[0].jobs.every((j) => j.status === "delivered"));
console.log(
  JSON.stringify({
    routineDelivered: 36,
    observedRushMs: Date.now() - rushStarted,
    routineProcessingMs:
      Math.max(...routine.map((j) => j.at)) -
      Math.min(
        ...completedRush[0].jobs
          .filter((j) => j.kind === "routine")
          .map((j) => j.createdAt),
      ),
    urgentLatencyMs: urgent.latency,
    pendingWhenUrgentObserved: priority[0].jobs.filter(
      (j) => j.kind === "routine" && j.status !== "delivered",
    ).length,
    failures: 0,
  }),
);
const abort = new AbortController();
try {
  const stream = await fetch(nodes[1] + "/day/8/api/events/" + session.id, {
    headers: { Accept: "text/event-stream", "X-Dispatch-Key": session.reader },
    signal: abort.signal,
  });
  assert.equal(stream.status, 200);
  const reader = stream.body.getReader();
  await reader.read();
  await action(nodes[0], { action: "interrupt" });
  await action(nodes[0], {
    action: "send",
    kind: "urgent",
    eventId: "live-recovery",
  });
  const change = await Promise.race([
    reader.read(),
    new Promise((_, reject) =>
      setTimeout(
        () => reject(Error("No cross-node live update")),
        10000,
      ).unref(),
    ),
  ]);
  assert.ok(change.value.length);
  await until(
    (s) =>
      s.inbox.some((j) => j.id === "live-recovery-0") &&
      s.jobs.find((j) => j.id === "live-recovery-0").attempts === 2,
  );
} finally {
  abort.abort();
}
await action(nodes[1], { action: "failure" });
await action(nodes[0], {
  action: "send",
  kind: "urgent",
  eventId: "live-retry",
});
await until(
  (s) =>
    s.inbox.some((j) => j.id === "live-retry-0") &&
    s.jobs.find((j) => j.id === "live-retry-0").attempts === 3,
);
const final = await until((s) => s.inbox.length === 39, 45000);
await request(nodes[1], "action", session.customer, {
  id: session.id,
  action: "acknowledge",
  requestId: "live-retry-0",
});
await until((s) => !!s.acknowledgedAt);
for (const host of nodes) {
  const customer = await request(host, "state/" + session.id, session.customer);
  assert.ok(customer.jobs.every((j) => j.orderId === "1042"));
  assert.ok(customer.inbox.every((j) => j.orderId === "1042"));
  assert.ok(customer.acknowledgedAt);
  assert.equal(customer.ownerHash, undefined);
}
assert.deepEqual(
  final[0].inbox.map((j) => j.id).sort(),
  final[1].inbox.map((j) => j.id).sort(),
);
for (const host of [base, ...nodes]) {
  const calendar = await (await fetch(host + "/days.json")).json();
  assert.equal(calendar[7].status, "published");
  assert.equal(calendar[7].href, "/day/8/");
  for (const path of [
    "/",
    "/status",
    ...Array.from({ length: 8 }, (_, i) => `/day/${i + 1}/`),
    "/day/8/code.json",
  ])
    assert.equal((await fetch(host + path)).status, 200, host + path);
  assert.equal(
    (await fetch(host + "/day/8/api/state/" + session.id)).status,
    403,
  );
  const forbidden = await fetch(host + "/day/8/api/action", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Dispatch-Key": session.reader,
    },
    body: JSON.stringify({ id: session.id, action: "paused", value: true }),
  });
  assert.equal(forbidden.status, 403);
}
console.log(
  "PASS: Day 8 published on existing hub and both nodes; concurrent cross-node deduplication, urgent delivery during dinner rush, live subscriptions, interruption recovery, transient retries, 36-update rush completion and scoped customer acknowledgement, private read-only access, all prior days and /status.",
);
