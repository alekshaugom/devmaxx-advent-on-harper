import test from "node:test";
import assert from "node:assert/strict";
import {
  initial,
  expire,
  act,
  snapshot,
  HOLD_MS,
  TICKET_MS,
} from "../examples/day-09-front-row/lib/domain.js";
const reserve = (s, owner, ids, now = 1000, nonce = "lease") =>
  act(
    s,
    owner,
    { action: "hold", seats: ids.map((id) => ({ id })) },
    now,
    nonce,
  );
const seats = (s, owner) =>
  snapshot(s, owner, 1001).seats.filter((x) => x.mine);
test("Day 9 competing owners, atomic selection, and four-seat cap", () => {
  const s = initial();
  reserve(s, "a", ["A1", "A2"]);
  assert.throws(() => reserve(s, "b", ["A2", "A3"]), { statusCode: 409 });
  assert.equal(s.seats.A3, undefined);
  reserve(s, "a", ["A3", "A4"]);
  assert.throws(() => reserve(s, "a", ["A5"]), { statusCode: 409 });
  assert.equal(Object.keys(s.seats).length, 4);
  assert.throws(
    () => act(s, "b", { action: "release", seats: seats(s, "a") }, 1002, "x"),
    { statusCode: 409 },
  );
});
test("Day 9 holds expire at the boundary; late requests cannot take a new lease", () => {
  const s = initial();
  reserve(s, "a", ["A1"]);
  const old = seats(s, "a");
  assert.equal(expire(s, 1000 + HOLD_MS - 1), false);
  assert.equal(expire(s, 1000 + HOLD_MS), true);
  reserve(s, "a", ["A1"], 1000 + HOLD_MS, "new");
  assert.throws(
    () =>
      act(s, "a", { action: "confirm", seats: old }, 1001 + HOLD_MS, "ticket"),
    { statusCode: 409 },
  );
  assert.throws(
    () =>
      act(s, "a", { action: "release", seats: old }, 1001 + HOLD_MS, "ticket"),
    { statusCode: 409 },
  );
  assert.equal(s.seats.A1.status, "held");
});
test("Day 9 confirmation is atomic, retry-safe, private, and expires after one hour", () => {
  const s = initial();
  reserve(s, "a", ["A1", "A2"]);
  const held = seats(s, "a");
  assert.throws(
    () =>
      act(
        s,
        "a",
        { action: "confirm", seats: [held[0], { id: "A2", lease: "wrong" }] },
        2000,
        "t",
      ),
    { statusCode: 409 },
  );
  assert.equal(s.seats.A1.status, "held");
  act(s, "a", { action: "confirm", seats: held }, 2000, "ticket");
  assert.equal(
    act(s, "a", { action: "confirm", seats: held }, 4000, "retry"),
    false,
  );
  assert.equal(s.seats.A1.until, 2000 + TICKET_MS);
  assert.equal(s.seats.A1.ticket, "ticket");
  const publicSeat = snapshot(s, "b", 4000).seats[0];
  assert.equal(publicSeat.owner, undefined);
  assert.equal(publicSeat.lease, undefined);
  assert.equal(publicSeat.ticket, undefined);
  assert.equal(snapshot(s, "a", 2000 + TICKET_MS).seats[0].status, "available");
  assert.equal(expire(s, 2000 + TICKET_MS), true);
  assert.equal(Object.keys(s.seats).length, 0);
});
test("Day 9 bounded history and invalid seat input", () => {
  const s = initial();
  assert.throws(() => reserve(s, "a", ["Z1"]), { statusCode: 400 });
  assert.throws(() => reserve(s, "a", ["A1", "A1"]), { statusCode: 400 });
  for (let i = 0; i < 40; i++) {
    reserve(s, "a", ["A1"], i * HOLD_MS, "x");
    expire(s, (i + 1) * HOLD_MS);
  }
  assert.equal(s.activity.length, 24);
});

test("Day 9 WebSocket ingress permits only the read-only route and trusted origins", async () => {
  const { installSecurity, requestClass } = await import("../hub/security.js");
  let upgrade;
  installSecurity({
    http() {},
    upgrade(fn) {
      upgrade = fn;
    },
  });
  for (const [path, origin, expected] of [
    ["/day/9/api/live", "http://localhost:10426", true],
    ["/day/9/api/live", "http://127.0.0.1:10426", true],
    ["/day/9/api/live", "https://evil.test", false],
    ["/FrontRowSale/", "http://localhost:10426", false],
    ["/day/9/api/action", "http://localhost:10426", false],
  ]) {
    let allowed = false,
      rejected = false;
    upgrade(
      { pathname: path, ip: "day9-test", headers: new Headers({ origin }) },
      {
        end() {
          rejected = true;
        },
      },
      null,
      () => {
        allowed = true;
      },
    );
    assert.equal(allowed, expected);
    assert.equal(rejected, !expected);
  }
  assert.equal(
    requestClass({ pathname: "/day/9/app.js", method: "GET" }),
    "static",
  );
  assert.equal(
    requestClass({ pathname: "/day/9/api/action", method: "POST" }),
    "chatWrite",
  );
});

test("Day 9 opening reservations use 24 seats in adjacent groups without overwriting visitors", async () => {
  const { seedGroups } =
    await import("../examples/day-09-front-row/lib/domain.js");
  const s = initial();
  reserve(s, "visitor", ["B2", "B3"], 1000);
  assert.equal(seedGroups(s, 1001), true);
  assert.equal(s.seats.B2.owner, "visitor");
  const seeded = Object.entries(s.seats).filter(([, s]) => s.seeded);
  assert.equal(seeded.length, 24);
  const groups = Object.groupBy(seeded, ([, s]) => s.ticket);
  assert.deepEqual(
    Object.values(groups)
      .map((g) => g.length)
      .sort(),
    [2, 2, 2, 2, 4, 4, 4, 4],
  );
  for (const group of Object.values(groups)) {
    assert.equal(new Set(group.map(([id]) => id[0])).size, 1);
    const numbers = group
      .map(([id]) => Number(id.slice(1)))
      .sort((a, b) => a - b);
    assert.equal(numbers.at(-1) - numbers[0], numbers.length - 1);
    assert.equal(numbers[0] <= 6, numbers.at(-1) <= 6);
  }
  const before = JSON.stringify(s);
  assert.equal(seedGroups(s, 2000), false);
  assert.equal(JSON.stringify(s), before);
  expire(s, 1001 + TICKET_MS);
  assert.equal(Object.keys(s.seats).length, 0);
  assert.equal(
    seedGroups(s, 1001 + TICKET_MS),
    false,
    "expired opening reservations are not continually regenerated",
  );
});

test("Day 9 one visitor can book the venue in four-seat batches", async () => {
  const { SEATS } = await import("../examples/day-09-front-row/lib/domain.js");
  const s = initial();
  for (let i = 0; i < SEATS.length; i += 4) {
    reserve(s, "buyer", SEATS.slice(i, i + 4), 1000, `batch-${i}`);
    if (i + 4 < SEATS.length)
      assert.throws(() => reserve(s, "buyer", [SEATS[i + 4]], 1000), {
        statusCode: 409,
      });
    const held = snapshot(s, "buyer", 1000).seats.filter(
      (x) => x.mine && x.status === "held",
    );
    act(s, "buyer", { action: "confirm", seats: held }, 1001, `ticket-${i}`);
    assert.equal(
      Object.values(s.seats).filter((x) => x.status === "held").length,
      0,
    );
  }
  assert.equal(
    snapshot(s, "buyer", 1002).seats.filter(
      (x) => x.mine && x.status === "sold",
    ).length,
    120,
  );
});

test('Day 9 renewal is owner-only, bounded to one hour, and rejects stale or expired tickets atomically', () => {
  assert.equal(TICKET_MS, 3600000);
  const s = initial(); reserve(s, 'a', ['A1','A2']);
  act(s,'a',{action:'confirm',seats:seats(s,'a')},2000,'ticket');
  const tickets = seats(s,'a');
  assert.throws(()=>act(s,'b',{action:'renew',seats:tickets},3000,'x'),{statusCode:409});
  const before=JSON.stringify(s);
  assert.throws(()=>act(s,'a',{action:'renew',seats:[tickets[0],{...tickets[1],until:0}]},3000,'x'),{statusCode:409});
  assert.equal(JSON.stringify(s),before);
  act(s,'a',{action:'renew',seats:tickets},3000,'renew');
  assert.equal(s.seats.A1.until,3000+TICKET_MS);
  assert.equal(s.seats.A2.until,3000+TICKET_MS);
  assert.throws(()=>act(s,'a',{action:'renew',seats:tickets},4000,'retry'),{statusCode:409});
  const renewed=seats(s,'a');
  assert.throws(()=>act(s,'a',{action:'renew',seats:renewed},3000+TICKET_MS,'late'),{statusCode:409});
  expire(s,3000+TICKET_MS); reserve(s,'b',['A1'],3000+TICKET_MS,'next');
  assert.throws(()=>act(s,'a',{action:'renew',seats:renewed},3001+TICKET_MS,'late'),{statusCode:409});
  assert.equal(s.seats.A1.owner,'b');
});
test('Day 9 booklet remembers confirmed seats and tracks availability without trusting history for ownership', async()=>{
  const {remember,pastTickets}=await import('../examples/day-09-front-row/web/booklet.js');
  const history=remember({},[{id:'A1',mine:true,status:'sold',until:1000,ticket:'t'},{id:'B1',mine:false,status:'sold',until:1000}]);
  assert.deepEqual(Object.keys(history),['A1']);
  assert.equal(pastTickets(history,[{id:'A1',status:'sold',mine:true,until:1000}],500).length,0);
  assert.equal(pastTickets(history,[{id:'A1',status:'available'}],1000)[0].available,true);
  assert.equal(pastTickets(history,[{id:'A1',status:'held',until:2000}],1000)[0].label,'Someone’s making a move');
  assert.equal(pastTickets(history,[{id:'A1',status:'sold',until:2000}],1000)[0].label,'Claimed by someone else');
  assert.equal(pastTickets(history,[{id:'A1',status:'sold',until:2000}],2000)[0].available,true);
  assert.equal(remember(history,[]).A1.ticket,'t');
});
