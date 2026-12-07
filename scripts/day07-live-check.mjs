// Bounded post-release smoke check. Unlike the integration suite, this creates
// only one disposable conversation and two messages, then deletes its own data.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
const base =
  process.env.SMOKE_BASE_URL || "https://2026.devmaxx-advent.harperfabric.com";
assert.ok(
  [
    "https://2026.devmaxx-advent.harperfabric.com",
    "http://localhost:10426",
  ].includes(base),
);
function client() {
  let cookie = "";
  return async (path, data) => {
    const response = await fetch(base + "/day/7/api/" + path, {
      signal: AbortSignal.timeout(30000),
      headers: {
        ...(data ? { "Content-Type": "application/json" } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
      },
      ...(data ? { method: "POST", body: JSON.stringify(data) } : {}),
    });
    if (response.headers.get("set-cookie"))
      cookie = response.headers.get("set-cookie").split(";")[0];
    const value = await response.json();
    assert.equal(response.status, 200, path + ": " + JSON.stringify(value));
    return value;
  };
}
const customer = client(),
  support = client();
let created = false;
try {
  const calendar = await (await fetch(base + "/days.json")).json();
  assert.equal(calendar[6].status, "published");
  for (const path of [
    "/",
    "/day/1/",
    "/day/2/",
    "/day/3/",
    "/day/4/",
    "/day/5/",
    "/day/6/",
    "/day/7/",
    "/status",
  ])
    assert.equal(
      (await fetch(base + path, { signal: AbortSignal.timeout(30000) })).status,
      200,
      path,
    );
  const unauth = await fetch(base + "/day/7/api/state/support");
  assert.equal(unauth.status, 403);
  assert.equal(unauth.headers.get("www-authenticate"), null);
  await customer("start", {});
  created = true;
  const invite = await customer("action", {
    role: "customer",
    action: "invite",
  });
  await support("pair", { pairing: invite.pairing });
  await customer("action", {
    role: "customer",
    action: "send",
    id: randomUUID(),
    text: "Day 7 deployment verification — customer.",
  });
  await support("action", {
    role: "support",
    action: "send",
    id: randomUUID(),
    text: "Day 7 deployment verification — support.",
  });
  const deadline = Date.now() + 15000;
  let state;
  do {
    state = await customer("state/customer");
    if (state.messages.length === 2) break;
    await new Promise((resolve) => setTimeout(resolve, 500));
  } while (Date.now() < deadline);
  assert.deepEqual(
    state.messages.map((m) => m.seq),
    [1, 2],
  );
  assert.deepEqual(
    state.messages.map((m) => m.role),
    ["customer", "support"],
  );
  console.log(
    "PASS: published Day 7, existing hub/days/status, no login challenge, private support access, two-way persisted ordered messages.",
  );
} finally {
  if (created) await customer("action", { role: "customer", action: "delete" });
}
