import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { registerHooks } from "node:module";
import {
  admit,
  idleMs,
  warningMs,
  leaseMs,
} from "../examples/day-18-folio/lib/seats.js";
import { installSecurity } from "../hub/security.js";
const session = () => ({
  id: crypto.randomUUID(),
  token: crypto.randomUUID(),
  zone: 0,
  rev: -1,
  meta: -1,
});
test("Folio queues writers in arrival order and checks the seat secret", () => {
  const guests = Array.from({ length: 13 }, session),
    list = [];
  guests.forEach((p, i) => {
    const { seat } = admit(list, { ...p, join: true }, 0);
    assert.equal(seat.status, i < 10 ? "editing" : "waiting");
    assert.equal(seat.position, Math.max(0, i - 9));
  });
  assert.throws(() =>
    admit(list, { ...guests[0], token: crypto.randomUUID(), leave: true }, 1),
  );
  admit(list, { ...guests[1], leave: true }, 2);
  assert.equal(admit(list, guests[11], 3).seat.position, 1);
  assert.equal(admit(list, guests[10], 3).seat.status, "editing");
  assert.equal(admit(list, guests[1], 4).seat.status, "expired");
  assert.equal(admit(list, { ...guests[1], join: true }, 4).seat.position, 3);
});
test("Heartbeats cannot prevent the five-minute warning and one-minute handoff", () => {
  const list = [],
    guests = Array.from({ length: 11 }, session);
  for (const g of guests) admit(list, { ...g, join: true }, 0);
  for (let t = 60000; t <= idleMs; t += 60000) {
    for (const [i, g] of guests.entries())
      admit(list, { ...g, active: i !== 0 }, t);
  }
  assert.equal(admit(list, guests[0], idleMs).seat.remaining, warningMs);
  assert.equal(
    admit(list, guests[10], idleMs + warningMs).seat.status,
    "editing",
  );
  assert.equal(
    admit(list, { ...guests[0], active: true }, idleMs + warningMs).seat.status,
    "expired",
  );
  assert.equal(
    admit(list, { ...guests[10], active: true }, 370000).seat.remaining,
    360000,
  );
  assert.equal(
    admit(list, guests[10], 370000 + leaseMs).seat.status,
    "expired",
  );
});
test("Folio WebSocket upgrade checks route and origin", () => {
  let upgrade;
  installSecurity({
    http() {},
    upgrade(fn) {
      upgrade = fn;
    },
  });
  for (const [pathname, origin, allow] of [
    ["/day/18/api/live", "http://localhost:10426", true],
    ["/day/18/api/live", "https://example.org", false],
    ["/day/18/api/sync", "http://localhost:10426", false],
  ]) {
    let accepted = false;
    upgrade(
      { pathname, ip: "local", headers: new Headers({ origin }) },
      { end() {} },
      null,
      () => (accepted = true),
    );
    assert.equal(accepted, allow);
  }
});
test(
  "Two socket sessions exchange pointers, selections and committed comments, while an eleventh cannot write",
  { timeout: 4000 },
  async (t) => {
    const fake = `export class Resource {getContext(){return {headers:new Headers()}}}
 export const server={hostname:'advent-local'},transaction=(_,run)=>run()
 const rows=new Map()
 export const databases={advent_day18:{FolioRoom:{get:key=>rows.get(key),lock:key=>rows.get(key)||{update(data){Object.assign(this,data)},save(){rows.set(key,this)}}}}}`;
    const hook = registerHooks({
      resolve(spec, ctx, next) {
        return spec === "harper"
          ? {
              shortCircuit: true,
              url: "data:text/javascript," + encodeURIComponent(fake),
            }
          : next(spec, ctx);
      },
    });
    t.after(() => hook.deregister());
    const { FolioLive, FolioSync } =
      await import("../examples/day-18-folio/resources.js");
    const observed = [];
    FolioLive.onAction = (_, kind, status) => {
      observed.push([kind, status]);
      throw Error("Observer unavailable");
    };
    t.after(() => delete FolioLive.onAction);
    const http = new FolioSync();
    const clients = Array.from({ length: 11 }, session);
    for (const g of clients) await http.post({ ...g, join: true });
    const comment = {
      type: "comment",
      text: "One shared note",
      key: crypto.randomUUID(),
    };
    const denied = await http.post({ ...clients[10], action: comment });
    assert.equal(denied.data.seat.status, "waiting");
    assert.equal(denied.data.threads, undefined);
    async function open(input) {
      const incoming = new EventEmitter();
      const stream = new FolioLive().connect(incoming);
      t.after(async () => {
        incoming.emit("close");
        await stream.return();
      });
      const next = async (key) => {
        for (;;) {
          const { done, value } = await stream.next();
          assert.ok(!done);
          if (value[key]) return value[key];
        }
      };
      assert.ok(await next("ready"));
      const first = next("reply");
      incoming.emit("data", { type: "sync", input });
      const reply = await first;
      assert.equal(reply.data.threads.length, 0);
      return { next, send: (data) => incoming.emit("data", data) };
    }
    const a = await open(clients[0]),
      b = await open(clients[1]);
    const point = { x: 0.5, y: 0.2, selection: ["abc", "xyz"], drag: false };
    a.send({ type: "point", point });
    const peer = await b.next("peer");
    assert.deepEqual(peer.point, point);
    assert.equal(peer.token, undefined);
    await new Promise((resolve) => setTimeout(resolve, 10));
    a.send({ type: "sync", input: { ...clients[0], action: comment } });
    assert.ok(await b.next("changed"));
    assert.equal((await a.next("reply")).status, 200);
    b.send({ type: "sync", input: clients[1] });
    const result = await b.next("reply");
    assert.equal(result.data.threads[0].text, comment.text);
    assert.equal(result.data.rev, 0);
    assert.deepEqual(observed, [["comment", 200]]);
  },
);
