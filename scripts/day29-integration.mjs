import assert from "node:assert/strict";
export async function verifyExchange(req) {
  const publicFeed = await req("/day/15/api/operations");
  assert.equal(publicFeed.status, 200);
  const { rows } = await publicFeed.json();
  assert.ok(rows.length <= 100);
  assert.ok(rows.every(row => Object.keys(row).sort().join() === "account,at,delta,label"));
  const headers = {
    "content-type": "application/json",
    origin: "http://localhost:10426",
  };
  const join = await req("/day/15/api/join", {
    method: "POST",
    headers,
    body: "{}",
  });
  assert.equal(join.status, 200);
  headers.cookie = join.headers.get("set-cookie").split(";")[0];
  const wallet = async () =>
    (await req("/day/15/api/state", { headers })).json();
  const start = (await wallet()).balance;
  async function send(fields) {
    const r = await req("/day/29/api/market", {
      method: "POST",
      headers,
      body: JSON.stringify(fields),
    });
    assert.equal(r.status, 200);
    return r.json();
  }
  const view = await send({ action: "view" });
  assert.equal(view.stocks.length, 6);
  const order = {
    action: "place",
    version: view.version,
    day: view.day,
    symbol: "SNTA",
    side: "buy",
    qty: 2,
    price: 1,
  };
  const [a, b] = await Promise.all([send(order), send(order)]);
  assert.equal(a.open.length, 1);
  assert.equal(a.cash - a.free.cash, 2);
  assert.deepEqual(a.receipt, b.receipt);
  assert.equal((await wallet()).balance, start - 2);
  const c = await send({
    action: "cancel",
    order: a.receipt.id,
    day: a.day,
    version: a.version,
  });
  assert.equal(c.free.cash, c.cash);
  assert.equal(c.open.length, 0);
  assert.equal((await wallet()).balance, start);
  const { statement } = await wallet();
  assert.deepEqual(
    statement.slice(0, 2).map((item) => item.delta),
    [2, -2],
  );
  assert.ok(statement.every((item) => !("account" in item)));
  assert.ok(
    statement[0].stock && statement[1].stock && !statement.at(-1).stock,
  );
  const holdings = await send({ action: "view", portfolioOnly: true });
  assert.deepEqual(holdings.holdings, []);
  assert.deepEqual(Object.keys(holdings).sort(), ["holdings", "rev"]);
}
