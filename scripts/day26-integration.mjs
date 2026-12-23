// Local only. Run with node scripts/day26-integration.mjs against the draft hub.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const origin = "http://localhost:10426";
const lodge = "/day/26/api/lodge";
async function guest() {
  const join = await fetch(origin + "/day/15/api/join", {
    method: "POST",
    headers: { origin, "Content-Type": "application/json" },
    body: "{}",
  });
  assert.equal(join.status, 200);
  const cookie = join.headers.get("set-cookie").split(";")[0];
  const initial = await join.json();
  async function request(path, body) {
    const response = await fetch(origin + path, {
      headers: { origin, cookie, "Content-Type": "application/json" },
      method: body ? "POST" : "GET",
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(12000),
    });
    return { status: response.status, data: await response.json() };
  }
  return { request, initial, key: randomUUID() };
}

const guests = await Promise.all([guest(), guest()]);
const snapshot = (await guests[0].request(lodge)).data;
assert.equal(snapshot.rooms.length, 61);
const start = Math.floor(snapshot.now / 86400000) + 45;
const end = start + 2;
const room = snapshot.rooms.find(
  (r) =>
    r.rate === 1500 &&
    snapshot.simulated.nights[r.number].slice(
      start - snapshot.simulated.first,
      end - snapshot.simulated.first,
    ) === "--" &&
    !snapshot.stays.some(
      (s) => s.room === r.number && start < s.end && end > s.start,
    ),
)?.number;
assert.ok(room, "No economy room available for the local test");
const hold = { action: "hold", room, start, end, guests: 2 };
const mine = (s) => s.mine && s.room === room;
try {
  const results = await Promise.all(
    guests.map((g) => g.request(lodge, { ...hold, key: g.key })),
  );
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  const winner = guests[results.findIndex((r) => r.status === 200)];
  const other = guests.find((g) => g !== winner);
  const shared = (await other.request(lodge)).data.stays.find(
    (s) => s.room === room && s.start === start,
  );
  assert.equal(shared.status, "Held");
  assert.equal(shared.key, undefined);
  assert.equal(
    shared.until - results.find((r) => r.status === 200).data.now,
    300000,
  );
  const paid = await winner.request(lodge, {
    action: "pay",
    key: winner.key,
    guestName: "Lodge test",
    arrival: "Evening",
  });
  assert.equal(paid.status, 200);
  assert.equal(paid.data.balance, winner.initial.balance - 3000);
  assert.equal(
    (
      await other.request(lodge, {
        ...hold,
        start: start + 1,
        end: end + 1,
        key: other.key,
      })
    ).status,
    409,
  );
  const bank = (await winner.request("/day/15/api/state")).data;
  assert.equal(bank.ledger.at(-1).kind, "lodge");
  assert.deepEqual(
    (await winner.request("/day/24/api/parcels", {})).data.parcels,
    [],
  );
} finally {
  for (const g of guests) {
    const state = (await g.request(lodge)).data;
    if (!state.stays.some((s) => mine(s) && s.key === g.key)) continue;
    const refunded = await g.request(lodge, { action: "cancel", key: g.key });
    assert.equal(refunded.status, 200);
    assert.equal(refunded.data.balance, g.initial.balance);
    assert.ok(!refunded.data.stays.some(mine));
    const bank = (await g.request("/day/15/api/state")).data;
    assert.equal(bank.ledger.at(-1).kind, "lodgeRefund");
  }
}
console.log(
  "PASS: simultaneous holds, privacy, overlapping nights, wallet, refund and parcel isolation.",
);
