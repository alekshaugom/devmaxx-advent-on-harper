// One disposable conversation, one expiring bucket sandbox and one delivery desk.
// Exercise both directions without logging session credentials or transcripts.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import { primary, secondary } from "../shared/session-owner.js";

const local = process.argv.includes("--local");
const site = local
  ? "http://localhost:10426"
  : "https://2026.devmaxx-advent.harperfabric.com";
const central = local ? site : "https://" + primary;
const west = local ? site : "https://" + secondary;

function client(day, host) {
  let cookie;
  return async (path, body, key, allowed = [200]) => {
    const response = await fetch(host + "/day/" + day + "/api/" + path, {
      method: body ? "POST" : "GET",
      headers: {
        Origin: host,
        "Content-Type": "application/json",
        ...(cookie && { Cookie: cookie }),
        ...(key && { "X-Dispatch-Key": key }),
      },
      body: body && JSON.stringify(body),
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
    const label = host + " Day " + day + " " + path.split("/")[0];
    assert(
      allowed.includes(response.status),
      label + " returned " + response.status,
    );
    const set = response.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0];
    return response.json();
  };
}

async function limiter() {
  const a = client(2, west),
    b = client(2, central);
  const { session } = await a("session", {});
  assert(session);
  const data = { session, key: "free" };
  await b("configure", { ...data, capacity: 1, rate: 1 });
  const attempts = await Promise.all(
    [a, b, a, b].map((call) => call("request", data, null, [200, 429])),
  );
  assert(
    attempts.some((v) => v.allowed) &&
      attempts.some((v) => v.allowed === false),
  );
  const { buckets } = await client(2, site)("state", { session });
  assert.equal(buckets.free.accepted + buckets.free.rejected, 4);
}
async function chat() {
  const customer = client(7, west),
    support = client(7, central);
  await customer("start", {});
  try {
    const invite = await customer("action", {
      role: "customer",
      action: "invite",
    });
    await support("pair", { pairing: invite.pairing });
    for (const [role, send] of [
      ["customer", customer],
      ["support", support],
    ]) {
      await send("action", {
        role,
        action: "send",
        id: randomUUID(),
        text: "Delivery check",
      });
    }
    for (const [role, read] of [
      ["customer", customer],
      ["support", support],
    ]) {
      const { messages } = await read("state/" + role);
      assert.deepEqual(
        messages.map((m) => [m.seq, m.role]),
        [
          [1, "customer"],
          [2, "support"],
        ],
      );
    }
  } finally {
    await customer("action", { role: "customer", action: "delete" });
  }
}
async function dispatch() {
  const a = client(8, west),
    b = client(8, central);
  const { id, owner, customer } = await a("start", {});
  const input = { id, action: "send", kind: "urgent", eventId: "deploy" };
  await b("action", input, owner);
  await a("action", input, owner);
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    const state = await a("state/" + id, null, customer);
    if (state.inbox.some((j) => j.id === "deploy-0")) break;
    await wait(500);
  }
  await a(
    "action",
    { id, action: "acknowledge", requestId: "deploy-0" },
    customer,
  );
  const state = await b("state/" + id, null, owner);
  assert(state.acknowledgedAt);
  assert.equal(state.duplicates, 1);
  assert.equal(state.inbox.filter((j) => j.id === "deploy-0").length, 1);
}
for (const [day, check] of [
  [2, limiter],
  [7, chat],
  [8, dispatch],
]) {
  try {
    await check();
    console.log("PASS session interactions on Day", day);
  } catch (error) {
    console.error("FAIL Day", day, error.message);
    process.exitCode = 1;
  }
}
