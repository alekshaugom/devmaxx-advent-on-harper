import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
const base = process.env.TEST_BASE_URL || "http://localhost:10426";
if (!["http://localhost:10426", "http://127.0.0.1:10426"].includes(base))
  throw Error("Day 7 tests require the isolated local instance.");
function client() {
  let cookie = "";
  return async (path, body, extra = {}) => {
    const r = await fetch(base + "/day/7/api/" + path, {
      method: body ? "POST" : "GET",
      headers: {
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
        ...extra.headers,
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: extra.signal || AbortSignal.timeout(10000),
    });
    if (r.headers.get("set-cookie"))
      cookie = r.headers.get("set-cookie").split(";")[0];
    return r;
  };
}
const customer = client(),
  support = client(),
  outsider = client(),
  replacement = client();
async function ok(request) {
  const response = await request;
  const data = await response.json();
  assert.equal(response.status, 200, JSON.stringify(data));
  return data;
}
let created = false,
  controller;
try {
  const startResponse = await customer("start", {});
  assert.equal(startResponse.status, 200);
  assert.match(
    startResponse.headers.get("set-cookie"),
    /HttpOnly; SameSite=Strict/,
  );
  const room = await startResponse.json();
  created = true;
  assert.equal((await ok(customer("start", {}))).id, room.id);
  assert.equal((await outsider("state/customer")).status, 403);
  assert.equal(
    (
      await outsider("action", {
        role: "customer",
        action: "send",
        id: randomUUID(),
        text: "intrusion",
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await customer(
        "action",
        { role: "customer", action: "heartbeat" },
        { headers: { Origin: "https://evil.example" } },
      )
    ).status,
    403,
  );
  const missingSession = await client()("state/support");
  assert.equal(missingSession.status, 403);
  assert.equal(missingSession.headers.get("www-authenticate"), null);
  const invite = await ok(
    customer("action", { role: "customer", action: "invite" }),
  );
  const paired = await ok(support("pair", { pairing: invite.pairing }));
  assert.equal(paired.id, room.id);
  assert.equal(
    (await outsider("pair", { pairing: invite.pairing })).status,
    200,
  );
  controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  const events = await support("events/support", undefined, {
    signal: controller.signal,
    headers: { Accept: "text/event-stream" },
  });
  assert.equal(events.status, 200);
  const reader = events.body.getReader(),
    decoder = new TextDecoder();
  let eventText = "";
  while (!eventText.includes("ready")) {
    const { value, done } = await reader.read();
    assert.equal(done, false);
    eventText += decoder.decode(value);
  }
  const id = randomUUID();
  await Promise.all(
    Array.from({ length: 5 }, () =>
      ok(
        customer("action", {
          role: "customer",
          action: "send",
          id,
          text: "First message",
        }),
      ),
    ),
  );
  while (!eventText.includes("changed")) {
    const { value, done } = await reader.read();
    assert.equal(done, false);
    eventText += decoder.decode(value);
  }
  clearTimeout(timeout);
  controller.abort();
  let state = await ok(support("state/support"));
  assert.equal(state.messages.length, 1);
  assert.equal(state.messages[0].seq, 1);
  assert.equal(
    (
      await customer("action", {
        role: "customer",
        action: "send",
        id,
        text: "Changed",
      })
    ).status,
    409,
  );
  await Promise.all(
    Array.from({ length: 8 }, (_, i) =>
      ok(
        (i % 2 ? support : customer)("action", {
          role: i % 2 ? "support" : "customer",
          action: "send",
          id: randomUUID(),
          text: `Concurrent ${i}`,
        }),
      ),
    ),
  );
  state = await ok(customer("state/customer"));
  assert.deepEqual(
    state.messages.map((m) => m.seq),
    Array.from({ length: 9 }, (_, i) => i + 1),
  );
  // A new read after a disconnected stream recovers every committed message.
  assert.deepEqual(
    (await ok(support("state/support"))).messages,
    state.messages,
  );
  const expiry = state.expiresAt;
  await ok(customer("action", { role: "customer", action: "heartbeat" }));
  assert.equal((await ok(customer("state/customer"))).expiresAt, expiry);
  const rotated = await ok(
    customer("action", { role: "customer", action: "invite" }),
  );
  await ok(replacement("pair", { pairing: rotated.pairing }));
  assert.equal(
    (await outsider("pair", { pairing: invite.pairing })).status,
    403,
  );
  assert.equal(
    (await client()("pair", { pairing: rotated.pairing.slice(0, -1) + "z" }))
      .status,
    400,
  );
  assert.equal((await support("state/support")).status, 403);
  await ok(replacement("action", { role: "support", action: "end" }));
  assert.equal(
    (
      await customer("action", {
        role: "customer",
        action: "send",
        id: randomUUID(),
        text: "Too late",
      })
    ).status,
    409,
  );
  assert.equal((await ok(customer("state/customer"))).messages.length, 9);
  await ok(customer("action", { role: "customer", action: "delete" }));
  created = false;
  assert.equal((await replacement("state/support")).status, 410);
  for (const name of ["SupportRoom", "SupportControl"])
    assert.ok(
      [401, 403, 404].includes((await fetch(base + "/" + name + "/")).status),
    );
  const page = await fetch(base + "/day/7/?side=support");
  assert.match(page.headers.get("x-robots-tag"), /noindex/);
  assert.equal(page.headers.get("www-authenticate"), null);
  const publicHtml = await page.text();
  assert.ok(!publicHtml.includes(invite.pairing));
  assert.ok(!publicHtml.includes('id="pair-code"'));
  for (const path of [
    "/days.json",
    "/robots.txt",
    "/llms.txt",
    "/sitemap.xml",
  ]) {
    const text = await (await fetch(base + path)).text();
    assert.ok(!text.includes(invite.pairing));
  }
  for (const file of ["", "style.css", "frame.css", "app.js", "code.json"])
    assert.equal((await fetch(base + "/day/7/" + file)).status, 200);
  console.log(
    "PASS: Day 7 cookie recovery, private pairing, cross-site rejection, reusable private links/rotated support credentials, live SSE, concurrent order, deduplicated retries, reconnect history, non-extending heartbeat, end/delete lifecycle, and private tables.",
  );
} finally {
  controller?.abort();
  if (created)
    await customer("action", { role: "customer", action: "delete" }).catch(
      () => {},
    );
}
