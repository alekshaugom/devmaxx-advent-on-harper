import test from "node:test";
import assert from "node:assert/strict";
import {
  fresh,
  operate,
  catalog,
} from "../examples/day-28-commons/lib/town.js";
import { rpc } from "../examples/day-28-commons/lib/mcp.js";
function setup() {
  const w = fresh();
  let t = 86400000;
  function player(key) {
    const bank = newWallet(t);
    const call = (action, params = {}) => {
      const before = w.version;
      const result = operate(
        w,
        { key: key.repeat(64), action, ...params },
        t,
        false,
        bank.balance,
      );
      if (w.version !== before) pay(bank, result.cost, t);
      return result;
    };
    call("state");
    const plan = (ops) => {
      call("preview", { ops });
      return call("state").plan.id;
    };
    return {
      call,
      plan,
      commit: (id) => call("commit", { id }),
      state: () => call("state"),
    };
  }
  return {
    w,
    a: player("a"),
    b: player("b"),
    advance: (n) => (t += n),
    now: () => t,
  };
}
const build = (kind, x = 0, y = 0) => ({ action: "build", kind, x, y });
test("Commons catalog, island bounds, collisions and price integrity", () => {
  const { a } = setup();
  assert.equal(Object.keys(catalog).length, 42);
  for (let op of [
    build("Pine", -1),
    build("Lodge", 18),
    build("Lamp", 9, 9),
    build("constructor"),
    build("Pine", 0.4),
    { ...build("Pine"), color: "css" },
  ])
    assert.throws(() => a.plan([op]));
  assert.throws(() => a.plan([build("Cabin"), build("Pine", 1, 1)]));
  const id = a.plan([{ ...build("Rink"), price: 0 }, build("Rink", 4)]);
  assert.equal(a.state().plan.shortfall, 50);
  assert.throws(() => a.commit(id));
  assert.equal(a.state().wallet.balance, 100);
});
test("One winner, stale preview rejected, duplicate charge impossible", () => {
  const { a, b } = setup();
  const id = a.plan([build("Cabin")]),
    id2 = b.plan([build("Pine")]);
  const result = a.commit(id);
  assert.deepEqual(a.commit(id), result);
  assert.equal(a.state().wallet.balance, 80);
  assert.throws(() => b.commit(id2), /changed/);
  assert.equal(b.state().wallet.balance, 100);
});
test("12h protection, attribution, both moved footprints and global quota", () => {
  const { w, a, b, advance, now } = setup();
  a.commit(a.plan([build("Lodge")]));
  const id = a.state().items.at(-1).id;
  const move = { action: "move", id, x: 4, y: 0 };
  assert.throws(() => b.plan([move]), /Protected/);
  advance(43200001);
  w.damage.push({ at: now(), n: 75 });
  assert.throws(() => b.plan([move]), /Village relocation/);
  w.damage = [];
  b.commit(b.plan([move]));
  assert.equal(b.state().wallet.remaining, 62);
  assert.equal(b.state().wallet.balance, 85);
  assert.equal(a.state().wallet.balance, 55);
  assert.equal(b.state().items.at(-1).by, a.state().wallet.name);
});
test("MCP and browser share the same rolling 20% allowance", () => {
  const { w, a, now, advance } = setup();
  const { code } = a.call("pair");
  const spaces = a.call("find", { kind: "Path" });
  const ops = spaces.slice(0, 80).map(([x, y]) => build("Path", x, y));
  operate(w, { code, action: "preview", ops }, now(), true, 10000);
  a.commit(a.state().plan.id);
  const last = build("Path", ...spaces[80]);
  assert.throws(() => a.plan([last]), /80-tile/);
  assert.throws(
    () =>
      operate(w, { code, action: "preview", ops: [last] }, now(), true, 10000),
    /80-tile/,
  );
  advance(86400000);
  assert.equal(a.state().wallet.remaining, 80);
});
test("Agent cannot spend, mint, or impersonate the browser. Pairing expires.", async () => {
  const { a, w, now, advance } = setup();
  const { code } = a.call("pair");
  const run = (q) => operate(w, q, now(), true, 10000);
  for (const action of ["commit", "pair", "start", "finish", "state", "sort"])
    assert.throws(() => run({ code, action }));
  const res = await rpc(
    {
      jsonrpc: "2.0",
      id: 0,
      method: "tools/call",
      params: { name: "get_wallet", arguments: { action: "start", code } },
    },
    run,
  );
  assert.equal(res.error.code, -32602);
  advance(3600000);
  assert.throws(() => run({ code, action: "wallet" }));
});
import { pay } from "../examples/day-28-commons/lib/bank.js";
import { brief } from "../examples/day-28-commons/web/brief.js";
import {
  newWallet,
  audit,
} from "../examples/day-15-christmas-market/lib/domain.js";
import { redeem } from "../examples/day-15-christmas-market/lib/commerce.js";
import { change } from "../examples/day-19-chimney-drop/lib/board.js";
test("Chimney Drop credit, Commons spending and retry reconcile in one wallet", async () => {
  const board = { active: [], bests: [] },
    payouts = [];
  const start = 10000;
  change(
    board,
    { action: "start", level: 0, name: "Roo" },
    "player",
    start,
    1,
    "user",
    payouts,
  );
  change(
    board,
    { action: "finish", start, seq: 0, elapsed: 1700, inputs: [1120] },
    "player",
    start + 1700,
    1,
    "user",
    payouts,
  );
  assert.equal(payouts[0].cents, 150);
  const row = {
    payload: JSON.stringify(newWallet(start)),
    update(data) {
      this.payload = data.payload;
    },
    save() {},
  };
  const store = {
    transaction: (_, fn) => fn(),
    Wallet: { get: () => row, lock: () => row },
  };
  const tally = {
    get: (key) => {
      assert.equal(key, "earned-user");
      return { payload: "150" };
    },
  };
  await redeem(store, "user", tally);
  const bank = JSON.parse(row.payload);
  pay(bank, 2, 12000);
  row.payload = JSON.stringify(bank);
  await redeem(store, "user", tally);
  const after = JSON.parse(row.payload);
  assert.equal(after.balance, 9950);
  assert.ok(
    audit(after).giftsMatch &&
      audit(after).walletMatches &&
      audit(after).balanced,
  );
  assert.throws(() => pay(after, 100, 12001));
  const { a } = setup();
  for (const action of ["start", "finish", "sort", "earn"])
    assert.throws(() => a.call(action));
});
test("Reject extra MCP arguments, non-catalog objects and stale pairing permissions", async () => {
  const { a, w, now } = setup();
  const { code } = a.call("pair");
  const run = (q) => operate(w, q, now(), true, 10000);
  const tool = (name, args) =>
    rpc(
      {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name, arguments: { code, ...args } },
      },
      run,
    );
  assert.equal((await tool("commit", {})).error.code, -32602);
  for (const op of [
    { ...build("Pine"), html: "tag" },
    { ...build("Pine"), price: -1 },
    { action: "move", id: 1, x: 1, y: 0, kind: "Pine" },
  ]) {
    assert.equal(
      (await tool("preview_construction", { ops: [op] })).error.code,
      -32602,
    );
  }
  assert.equal(
    (await tool("preview_construction", { ops: [build("<tag>")] })).result
      .isError,
    true,
  );
  assert.equal(a.state().plan, null);
  const result = await tool("preview_construction", { ops: [build("Pine")] });
  assert.ok(!JSON.stringify(result).includes(code));
  const id = a.state().plan.id;
  a.call("revoke");
  assert.throws(() => a.commit(id));
  assert.throws(() => run({ action: "wallet", code }));
  assert.equal(a.state().wallet.balance, 100);
});
test("Prompt requests one design without sending credentials in URLs", () => {
  const text = brief("private-code", "https://example.com/day/28/");
  assert.match(text, /What would you like to build in the village\?/);
  assert.match(text, /stop and wait for my answer/);
  assert.match(text, /https:\/\/example.com\/day\/19\//);
  assert.equal(text.split("private-code").length, 2);
});

import {
  designBrief,
  readPlan,
  surprise,
} from "../examples/day-28-commons/web/brief.js";
test("Text-only map omits credentials and accepts only bounded catalog placements", () => {
  const { a } = setup();
  const state = a.state();
  state.wallet.balance = 30.75;
  const text = designBrief(state);
  assert.ok(!text.includes(state.wallet.name));
  assert.match(text, /30\.75 Santa Bucks/);
  assert.match(text, /What would you like to build in the village\?/);
  assert.match(text, /stop and wait for my answer/);
  assert.equal(text.split("?").length, 2);
  assert.ok(!text.includes("127.0.0.1"));
  const block = (body) => "BEGIN VILLAGE\n" + body + "\nEND VILLAGE";
  for (const bad of [
    "Pine 20 1",
    "Pine 1 0 html",
    "move 1 2",
    "constructor 1 2",
    "remove 1",
    "Pine 1 1 teal extra",
    "Pine 0 1\n".repeat(81),
  ])
    assert.throws(() => readPlan(block(bad), state));
  const ops = readPlan(
    "My plan\n" + block("Cabin 0 0 teal\nPine 2 0") + "\nReview it.",
    state,
  );
  assert.ok(ops.every((o) => o.action === "build"));
  a.call("preview", { ops, imported: true });
  assert.equal(a.state().plan.imported, true);
  assert.equal(a.state().plan.cost, 22);
  assert.equal(a.state().wallet.balance, 100);
});

test("One-click designs respect remaining funds, footprint and edit limits", () => {
  for (const [balance, remaining] of [
    [100, 80],
    [22.3, 12],
    [1, 1],
    [8, 3],
    [50, 4],
  ]) {
    const { a } = setup();
    const state = a.state();
    Object.assign(state.wallet, { balance, remaining });
    for (const fraction of [0, 0.3, 0.6, 0.99]) {
      const ops = surprise(state, () => fraction);
      const plan = a.call("quote", { ops });
      assert.ok(ops.length && plan.tiles <= remaining && plan.cost <= balance);
      assert.ok(ops.every((o) => o.action === "build"));
    }
  }
  const state = setup().a.state();
  state.wallet.balance = 0.95;
  assert.throws(() => surprise(state), /Chimney Drop/);
  state.wallet.remaining = 0;
  state.wallet.balance = 100;
  assert.throws(() => surprise(state), /allowance/);
});

import { generatePlan } from "../examples/day-28-commons/web/provider.js";
test("Direct designs send one bounded request to the chosen provider with the key only in its auth header", async (t) => {
  const state = setup().a.state(),
    signal = new AbortController().signal;
  const plan = "BEGIN VILLAGE\nLamp 0 0\nEND VILLAGE";
  const request = t.mock.method(globalThis, "fetch", async (url, options) => {
    const claude = url === "https://api.anthropic.com/v1/messages";
    assert.equal(options.redirect, "error");
    assert.equal(options.credentials, "omit");
    assert.equal(options.cache, "no-store");
    assert.ok(!options.body.includes("dummysecret"));
    assert.ok(options.body.includes("A single lamp"));
    assert.ok(!options.body.includes("stop and wait"));
    return Response.json(
      claude
        ? { content: [{ type: "text", text: plan }] }
        : { output: [{ content: [{ type: "output_text", text: plan }] }] },
    );
  });
  for (const [provider, key] of [
    ["anthropic", "sk-ant-dummysecret1234"],
    ["openai", "sk-dummysecret1234"],
  ]) {
    const text = await generatePlan(
      state,
      provider,
      key,
      "A single lamp",
      signal,
    );
    assert.equal(readPlan(text, state)[0].kind, "Lamp");
  }
  assert.deepEqual(
    request.mock.calls.map((c) => c.arguments[0]),
    [
      "https://api.anthropic.com/v1/messages",
      "https://api.openai.com/v1/responses",
    ],
  );
  assert.equal(
    request.mock.calls[0].arguments[1].headers["x-api-key"],
    "sk-ant-dummysecret1234",
  );
  assert.equal(
    request.mock.calls[1].arguments[1].headers.Authorization,
    "Bearer sk-dummysecret1234",
  );
  await assert.rejects(
    generatePlan(state, "openai", "sk-ant-dummysecret1234", "A lamp", signal),
    /selected provider/,
  );
  await assert.rejects(
    generatePlan(state, "unknown", "sk-dummysecret1234", "A lamp", signal),
    /Choose a provider/,
  );
  assert.equal(request.mock.callCount(), 2);
});
