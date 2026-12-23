import assert from "node:assert/strict";

export async function verifyCommons(req, origin = "http://localhost:10426") {
  const join = await req("/day/15/api/join", {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: "{}",
  });
  assert.equal(join.status, 200);
  const cookie = join.headers.get("set-cookie").split(";")[0];
  async function post(path, q, status = 200) {
    const r = await req("/day/28/" + path, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(path === "mcp" ? {} : { origin, cookie }),
        accept: "application/json, text/event-stream",
      },
      body: JSON.stringify(q),
    });
    assert.equal(r.status, status, path + " " + (q.action || q.method));
    if (status !== 202) return r.json();
  }
  const api = (action, data = {}) => post("api/town", { action, ...data });
  const rpc = (method, params = {}) =>
    post("mcp", { jsonrpc: "2.0", id: 1, method, params });
  const call = async (name, args = {}) =>
    (await rpc("tools/call", { name, arguments: args })).result;
  const { wallet, catalog } = await api("state");
  assert.equal(wallet.balance, 100);
  assert.equal(Object.keys(catalog).length, 42);
  assert.ok(
    (await rpc("initialize", { protocolVersion: "2025-06-18" })).result
      .capabilities.tools,
  );
  await post(
    "mcp",
    { jsonrpc: "2.0", method: "notifications/initialized" },
    202,
  );
  assert.equal((await rpc("tools/list")).result.tools.length, 9);
  const { code } = await api("pair");
  assert.equal((await call("get_wallet", { code: "bad" })).isError, true);
  const [[x, y]] = JSON.parse(
    (await call("find_buildable_area", { code, kind: "Pine" })).content[0].text,
  );
  const ops = [{ action: "build", kind: "Pine", x, y }];
  const quote = JSON.parse(
    (await call("quote_construction", { code, ops })).content[0].text,
  );
  assert.equal(quote.cost, 2);
  assert.ok(!(await call("preview_construction", { code, ops })).isError);
  const { plan } = await api("state");
  assert.ok(plan.agent);
  const receipts = await Promise.all([
    api("commit", { id: plan.id }),
    api("commit", { id: plan.id }),
  ]);
  assert.deepEqual(receipts[0], receipts[1]);
  assert.equal((await api("state")).wallet.balance, 98);
  await api("revoke");
  assert.equal((await call("get_wallet", { code })).isError, true);
}
