import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
const base = process.env.TEST_BASE_URL || "http://localhost:10426";
if (!/^http:\/\/(localhost|127\.0\.0\.1):10426$/.test(base))
  throw Error(
    "Run this inventory-changing test against the isolated local Harper only.",
  );
const origin = new URL(base).origin;
async function request(path, body, cookie, signal) {
  const response = await fetch(base + "/day/15/api/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      ...(body ? { "content-type": "application/json", origin } : {}),
      ...(cookie ? { cookie } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: signal || AbortSignal.timeout(20000),
  });
  const data = await response.json();
  return {
    status: response.status,
    data,
    cookie: response.headers.get("set-cookie")?.split(";")[0],
  };
}
const join = await request("join", {});
assert.equal(join.status, 200, JSON.stringify(join));
assert.equal(join.data.balance, 10000);
assert.match(join.cookie, /christmas_wallet=/);
const cookie = join.cookie;
const input = { action: "buy", product: "gingerbread", key: randomUUID() };
const initial = join.data.products.find(
  (p) => p.id === input.product,
).available;
assert.ok(
  initial > 0,
  "Test needs one gingerbread gift in the local inventory.",
);
const retries = await Promise.all(
  Array.from({ length: 12 }, () => request("action", input, cookie)),
);
for (const r of retries) assert.equal(r.status, 200, JSON.stringify(r));
assert.equal(retries.filter((r) => !r.data.replayed).length, 1);
let state = (await request("state", null, cookie)).data;
assert.equal(state.balance, 8800);
assert.equal(state.orders.length, 1);
assert.equal(
  state.products.find((p) => p.id === input.product).available,
  initial - 1,
);
assert.equal(
  (await request("action", { ...input, product: "mittens" }, cookie)).status,
  409,
);
const second = await request("join", {});
assert.equal(
  (
    await request(
      "action",
      { action: "refund", order: input.key, key: randomUUID() },
      second.cookie,
    )
  ).status,
  404,
);
const refunds = await Promise.all(
  Array.from({ length: 12 }, () =>
    request(
      "action",
      { action: "refund", order: input.key, key: randomUUID() },
      cookie,
    ),
  ),
);
assert.equal(refunds.filter((r) => r.data.outcome === "refunded").length, 1);
state = (await request("state", null, cookie)).data;
assert.equal(state.balance, 10000);
assert.equal(state.ledger.length, 3);
assert.equal(
  state.products.find((p) => p.id === input.product).available,
  initial,
);
const overdraw = await Promise.all(
  Array.from({ length: 12 }, () =>
    request(
      "action",
      { action: "buy", product: "gingerbread", key: randomUUID() },
      cookie,
    ),
  ),
);
assert.equal(overdraw.filter((r) => r.data.outcome === "purchased").length, 8);
state = (await request("state", null, cookie)).data;
assert.equal(state.balance, 400);
assert.ok(
  state.audit.balanced && state.audit.walletMatches && state.audit.giftsMatch,
);
for (const o of state.orders.filter((o) => !o.refundedAt))
  assert.equal(
    (
      await request(
        "action",
        { action: "refund", order: o.id, key: randomUUID() },
        cookie,
      )
    ).data.outcome,
    "refunded",
  );
const lost = {
  action: "buy",
  product: "gingerbread",
  key: randomUUID(),
  slowReply: true,
};
await assert.rejects(() =>
  request("action", lost, cookie, AbortSignal.timeout(400)),
);
const recovered = await request(
  "action",
  { ...lost, slowReply: false },
  cookie,
);
assert.equal(recovered.status, 200);
assert.equal(recovered.data.outcome, "purchased");
assert.equal(recovered.data.replayed, true);
assert.equal(
  (
    await request(
      "action",
      { action: "refund", order: lost.key, key: randomUUID() },
      cookie,
    )
  ).data.outcome,
  "refunded",
);
assert.equal((await request("join", {}, cookie)).data.balance, 10000);
const sleigh = (await request("state", null, cookie)).data.products.find(
  (p) => p.id === "sleigh",
);
if (sleigh.available === 1) {
  const contenders = [cookie, second.cookie];
  const keys = [randomUUID(), randomUUID()];
  const race = await Promise.all(
    contenders.map((visitor, i) =>
      request(
        "action",
        { action: "buy", product: "sleigh", key: keys[i] },
        visitor,
      ),
    ),
  );
  assert.equal(race.filter((r) => r.data.outcome === "purchased").length, 1);
  assert.equal(race.filter((r) => r.data.outcome === "sold-out").length, 1);
  const winner = race.findIndex((r) => r.data.outcome === "purchased");
  assert.equal(
    (
      await request(
        "action",
        { action: "refund", order: keys[winner], key: randomUUID() },
        contenders[winner],
      )
    ).data.outcome,
    "refunded",
  );
} else throw Error("The local last-gift race requires one golden sleigh.");
assert.equal((await request("state")).status, 401);
const cross = await fetch(base + "/day/15/api/action", {
  method: "POST",
  headers: {
    "content-type": "application/json",
    origin: "https://evil.example",
    cookie,
  },
  body: JSON.stringify(input),
});
assert.equal(cross.status, 403);
for (const table of ["ChristmasWallet", "ChristmasStock", "ChristmasRegistry"])
  assert.equal((await fetch(base + "/" + table + "/")).status, 404);
for (const path of [
  "/day/15/",
  "/day/15/style.css",
  "/day/15/app.js",
  "/day/15/code.json",
  "/day/15/assets/social-preview-v1.png",
])
  assert.equal((await fetch(base + path)).status, 200);
console.log(
  "Day 15 integration passed: concurrent retries, overdraft protection, owner-bound refunds, response-loss recovery, cookie persistence, private tables, and restored test inventory.",
);
