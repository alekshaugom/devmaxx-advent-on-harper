import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { WebSocket } from "ws";
const base = process.env.TEST_BASE_URL || "http://localhost:10426";
const keys = Array.from({ length: 12 }, () => randomBytes(24).toString("hex"));
const read = async (key) => {
  const r = await fetch(base + "/day/9/api/state", {
    headers: { "X-Front-Row-Key": key },
    signal: AbortSignal.timeout(10000),
  });
  assert.equal(r.status, 200, await r.clone().text());
  return r.json();
};
const act = (key, action, seats) =>
  fetch(base + "/day/9/api/action", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Front-Row-Key": key },
    body: JSON.stringify({ action, seats }),
    signal: AbortSignal.timeout(15000),
  });
const messages = [];
const ws = new WebSocket(base.replace(/^http/, "ws") + "/day/9/api/live", {
  headers: { Origin: new URL(base).origin },
});
ws.on("open", () => ws.send(JSON.stringify({ key: keys[11] })));
let socketError;
ws.on("error", (e) => {
  socketError = e;
});
ws.on("message", (data) => messages.push(JSON.parse(data)));
async function until(predicate) {
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    if (socketError) throw socketError;
    if (predicate()) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw Error("Day 9 WebSocket condition timed out");
}
try {
  await until(() => messages.length > 0);
  const available = (await read(keys[0])).seats
    .filter((s) => s.status === "available")
    .slice(-7);
  assert.ok(
    available.length >= 7,
    "Need seven available demo seats to verify without touching visitors’ reservations.",
  );
  const target = available[0].id;
  const attempts = await Promise.all(
    keys.slice(0, 8).map((key) => act(key, "hold", [{ id: target }])),
  );
  assert.equal(attempts.filter((r) => r.status === 200).length, 1);
  assert.ok(attempts.every((r) => [200, 409].includes(r.status)));
  const winner = keys[attempts.findIndex((r) => r.status === 200)];
  await until(() =>
    messages.some((m) =>
      m.seats.some((s) => s.id === target && s.status === "held"),
    ),
  );
  const held = (await read(winner)).seats.find((s) => s.id === target);
  const guest = messages
    .findLast((m) =>
      m.seats.some((s) => s.id === target && s.status === "held"),
    )
    .seats.find((s) => s.id === target);
  assert.equal(guest.mine, false);
  assert.equal(guest.lease, undefined);
  assert.equal(guest.owner, undefined);
  assert.equal((await act(keys[10], "confirm", [held])).status, 409);
  assert.equal(
    (await act(winner, "hold", [available[1], available[2], available[3]]))
      .status,
    200,
  );
  assert.equal((await act(winner, "hold", [available[4]])).status, 409);
  const owned = (await read(winner)).seats.filter((s) => s.mine);
  const invalidGroup = owned.map((seat, i) =>
    i === owned.length - 1 ? { ...seat, lease: "stale-lease" } : seat,
  );
  assert.equal((await act(winner, "confirm", invalidGroup)).status, 409);
  assert.equal(
    (await read(winner)).seats.filter((s) => s.mine && s.status === "held")
      .length,
    4,
  );
  const confirmations = await Promise.all(
    Array.from({ length: 4 }, () => act(winner, "confirm", owned)),
  );
  assert.ok(confirmations.every((r) => r.status === 200));
  // Each WebSocket snapshot must see all four committed together, never a partial sale.
  for (const message of messages) {
    const count = message.seats.filter(
      (s) => owned.some((o) => o.id === s.id) && s.status === "sold",
    ).length;
    assert.ok(
      count === 0 || count === 4,
      "group checkout must not expose partial confirmation",
    );
  }
  const sold = (await read(winner)).seats.filter((s) => s.mine);
  assert.equal(sold.length, 4);
  assert.ok(sold.every((s) => s.status === "sold"));
  assert.equal(new Set(sold.map((s) => s.ticket)).size, 1);
  const confirmStates = await Promise.all(confirmations.map((r) => r.json()));
  assert.equal(
    new Set(
      confirmStates.map((s) => s.seats.find((x) => x.id === target).until),
    ).size,
    1,
  );
  await until(() =>
    messages.some(
      (m) => m.seats.find((s) => s.id === target)?.status === "sold",
    ),
  );
  // The entire selection is rejected if just one seat belongs to somebody else.
  assert.equal(
    (await act(keys[10], "hold", [available[4], { id: target }])).status,
    409,
  );
  assert.equal(
    (await read(keys[10])).seats.find((s) => s.id === available[4].id).status,
    "available",
  );
  const renewal = await act(winner, "renew", sold);
  assert.equal(renewal.status, 200);
  const renewed = (await renewal.json()).seats.filter(s => s.mine);
  assert.ok(renewed.every(s => s.until > sold[0].until));
  assert.equal((await act(winner, "renew", sold)).status, 409);
  assert.equal((await act(keys[10], "renew", renewed)).status, 409);
  assert.equal((await act(winner, "release", sold)).status, 200);
  await until(
    () =>
      messages.findLast(
        (m) => m.seats.find((s) => s.id === target)?.status === "available",
      )?.version > confirmStates[0].version,
  );
  assert.equal((await act(winner, "hold", [{ id: target }])).status, 200);
  assert.equal((await act(winner, "confirm", [held])).status, 409);
  assert.equal((await act(winner, "release", [held])).status, 409);
  // Parallel selections by one identity must not slip past the shared cap.
  const capAttempts = await Promise.all(
    available.slice(1, 6).map((seat) => act(keys[9], "hold", [seat])),
  );
  assert.equal(capAttempts.filter((r) => r.status === 200).length, 4);
  assert.equal(capAttempts.filter((r) => r.status === 409).length, 1);
  assert.equal((await read(keys[9])).seats.filter((s) => s.mine).length, 4);
  // Regression: venue inventory continues beyond eight confirmed reservations.
  const moreSeats = (await read(keys[0])).seats
    .filter((s) => s.status === "available")
    .slice(-16);
  assert.equal(moreSeats.length, 16);
  const key = randomBytes(24).toString("hex");
  keys.push(key);
  for (let visitor = 0; visitor < 4; visitor++) {
    assert.equal(
      (await act(key, "hold", moreSeats.slice(visitor * 4, visitor * 4 + 4)))
        .status,
      200,
    );
    const held = (await read(key)).seats.filter(
      (s) => s.mine && s.status === "held",
    );
    assert.equal((await act(key, "confirm", held)).status, 200);
    assert.equal(
      (await read(key)).seats.filter((s) => s.mine && s.status === "sold")
        .length,
      4 * (visitor + 1),
    );
  }
  console.log(
    "PASS: one visitor confirmed 16 seats in four batches; no lifetime or global eight-seat cutoff.",
  );
  const disjoint = (await read(keys[0])).seats
    .filter((s) => s.status === "available")
    .slice(0, 8);
  assert.equal(disjoint.length, 8);
  const independent = [
    randomBytes(24).toString("hex"),
    randomBytes(24).toString("hex"),
  ];
  keys.push(...independent);
  const results = await Promise.all(
    independent.map((key, i) =>
      act(key, "hold", disjoint.slice(i * 4, i * 4 + 4)),
    ),
  );
  assert.ok(
    results.every((r) => r.status === 200),
    "disjoint groups must both reserve successfully",
  );
  for (const key of independent)
    assert.equal(
      (await read(key)).seats.filter((s) => s.mine && s.status === "held")
        .length,
      4,
    );
  console.log(
    "PASS: independent seat groups book concurrently; invalid group checkout leaves all four holds intact.",
  );
  for (const name of ["FrontRowSale", "FrontRowSeat", "FrontRowBuyer"])
    assert.ok(
      [401, 403, 404].includes((await fetch(base + "/" + name + "/")).status),
    );
  const code = await (await fetch(base + "/day/9/code.json")).json();
  assert.equal(code.day, 9);
  console.log(
    "PASS: Day 9 eight simultaneous buyers yield one winner; live WebSocket held/sold/released updates; four-seat cap; atomic checkout; duplicate confirmation; stale leases; private snapshots and table.",
  );
} finally {
  ws.close();
  for (const key of keys) {
    const owned = (await read(key)).seats.filter((s) => s.mine);
    for (let i = 0; i < owned.length; i += 4)
      await act(key, "release", owned.slice(i, i + 4));
  }
}
