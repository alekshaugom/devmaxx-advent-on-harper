import assert from "node:assert/strict";
const base = process.env.TEST_BASE_URL || "http://localhost:10426";
const req = (path, key, body) =>
  fetch(base + "/day/8/api/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      ...(key ? { "X-Dispatch-Key": key } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(12000),
  });
const start = await req("start", null, {});
assert.equal(start.status, 200);
const s = await start.json();
const act = async (input, key = s.owner) => {
  const r = await req("action", key, { id: s.id, ...input });
  assert.equal(r.status, 200, await r.clone().text());
  return r.json();
};
const state = async () => {
  const r = await req("state/" + s.id, s.owner);
  assert.equal(r.status, 200);
  return r.json();
};
async function until(predicate, timeout = 16000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const value = await state();
    if (predicate(value)) return value;
    await new Promise((r) => setTimeout(r, 300));
  }
  throw Error("Day 8 condition timed out");
}
assert.equal((await req("state/" + s.id, "0".repeat(48))).status, 403);
assert.equal(
  (await req("action", s.reader, { id: s.id, action: "quiet", value: true }))
    .status,
  403,
);
await act({ action: "quiet", value: true });
await act({ action: "send", kind: "campaign", eventId: "batch" });
const control = new AbortController();
const stream = await fetch(base + "/day/8/api/events/" + s.id, {
  headers: { Accept: "text/event-stream", "X-Dispatch-Key": s.reader },
  signal: control.signal,
});
assert.equal(stream.status, 200);
const reader = stream.body.getReader();
assert.ok((await reader.read()).value.length);
await Promise.all(
  Array.from({ length: 6 }, () =>
    act({ action: "send", kind: "urgent", eventId: "urgent-one" }),
  ),
);
const delivered = await until((v) => v.inbox.length === 1);
assert.equal(delivered.duplicates, 5);
assert.equal(delivered.jobs.filter((j) => j.kind === "urgent").length, 1);
assert.equal(
  delivered.jobs.filter(
    (j) => j.kind === "campaign" && j.status === "delivered",
  ).length,
  0,
);
assert.ok((await reader.read()).value.length);
control.abort();
await act({ action: "interrupt" });
await act({ action: "send", kind: "urgent", eventId: "recovery" });
await until((v) => v.log.some((l) => l.text.includes("interrupted")));
const recovered = await until((v) =>
  v.inbox.some((j) => j.id === "recovery-0"),
);
assert.equal(recovered.jobs.find((j) => j.id === "recovery-0").attempts, 2);
await act({ action: "failure" });
await act({ action: "send", kind: "urgent", eventId: "retry" });
const retried = await until((v) => v.inbox.some((j) => j.id === "retry-0"));
assert.equal(retried.jobs.find((j) => j.id === "retry-0").attempts, 3);
await act({ action: "quiet", value: false });
await until((v) => v.inbox.some((j) => j.kind === "campaign"));
await act({ action: "campaigns", value: false });
await until((v) => v.jobs.some((j) => j.status === "suppressed"));
for (const name of ["DispatchSession", "DispatchQuota"])
  assert.ok(
    [401, 403, 404].includes((await fetch(base + "/" + name + "/")).status),
  );
const walkthrough = await (await fetch(base + "/day/8/code.json")).json();
assert.equal(walkthrough.day, 8);
assert.equal(walkthrough.sections.length, 8);
console.log(
  "PASS: Day 8 private reader, live subscription, concurrent deduplication, priority during quiet hours, interrupted claim recovery, retry backoff, preference suppression and actual-source walkthrough.",
);

// Customer permission and projection are enforced by the API, not only the UI.
const created = await (await req("start", null, {})).json();
const post = (body, key = created.owner) =>
  req("action", key, { id: created.id, ...body });
assert.equal(
  (await post({ action: "send", kind: "routine", eventId: "dinner" })).status,
  200,
);
assert.equal(
  (await post({ action: "send", kind: "urgent", eventId: "gate" })).status,
  200,
);
let customer;
for (let attempt = 0; attempt < 40; attempt++) {
  customer = await (await req("state/" + created.id, created.customer)).json();
  if (customer.inbox.some((j) => j.id === "gate-0")) break;
  await new Promise((r) => setTimeout(r, 250));
}
assert.ok(customer.inbox.some((j) => j.id === "gate-0"));
assert.ok(customer.jobs.every((j) => j.orderId === "1042"));
assert.ok(customer.inbox.every((j) => j.orderId === "1042"));
assert.equal(customer.canAcknowledge, true);
for (const key of ["ownerHash", "readerHash", "customerHash"])
  assert.equal(customer[key], undefined);
assert.equal(
  (
    await post(
      { action: "send", kind: "urgent", eventId: "forbidden" },
      created.customer,
    )
  ).status,
  403,
);
assert.equal(
  (await post({ action: "paused", value: true }, created.customer)).status,
  403,
);
assert.equal(
  (await post({ action: "acknowledge", requestId: "gate-0" }, created.reader))
    .status,
  403,
);
assert.equal(
  (await post({ action: "acknowledge", requestId: "wrong" }, created.customer))
    .status,
  409,
);
assert.equal(
  (await post({ action: "acknowledge", requestId: "gate-0" }, created.customer))
    .status,
  200,
);
assert.equal(
  (await post({ action: "send", kind: "urgent", eventId: "gate" })).status,
  200,
);
const ownerView = await (
  await req("state/" + created.id, created.owner)
).json();
assert.ok(ownerView.acknowledgedAt);
assert.equal(ownerView.duplicates, 1);
assert.ok(ownerView.jobs.some((j) => j.orderId !== "1042"));
assert.ok(
  ownerView.jobs.some(
    (j) => j.kind === "routine" && ["pending", "processing"].includes(j.status),
  ),
);
console.log(
  "PASS: dinner rush, reserved urgent processing, customer order isolation, acknowledgement permissions and duplicate retention.",
);
