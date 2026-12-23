import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
export async function verifyVillage(req) {
  const viewer = randomBytes(16).toString("hex");
  const room = async (body, status = 200, extra = {}) => {
    const r = await req("/day/27/api/room", {
      method: "POST",
      headers: { ...extra, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    assert.equal(r.status, status);
    return r.json();
  };
  await room({ viewer, text: "!unknown" }, 422);
  const sent = await room({ viewer, text: "Blizzard" });
  assert.equal(sent.effects.blizzard, sent.now);
  const another = await room({ viewer: randomBytes(16).toString("hex") });
  assert.ok(
    another.messages.some(
      (m) => m.name === sent.name && m.command === "blizzard",
    ),
  );
  assert.ok(!JSON.stringify(another).includes(viewer));

  const headers = {
    origin: "http://localhost:10426",
    "content-type": "application/json",
  };
  const join = await req("/day/15/api/join", {
    method: "POST",
    headers,
    body: "{}",
  });
  assert.equal(join.status, 200);
  const before = await join.json();
  headers.cookie = join.headers.get("set-cookie").split(";")[0];
  const claim = { viewer, text: "throw 2", collect: true, points: 999999 };
  const blocked = await room(claim, 200, {
    ...headers,
    origin: "https://example.org",
  });
  assert.equal(blocked.reward.retry, true);
  const results = await Promise.all(
    [viewer, randomBytes(16).toString("hex")].map((id) =>
      room({ ...claim, viewer: id }, 200, headers),
    ),
  );
  assert.deepEqual(results.map((r) => r.reward.points).sort(), [200, 200]);
  const after = await (await req("/day/15/api/state", { headers })).json();
  assert.equal(after.balance, before.balance + 400);
  assert.equal(after.statement[0].label, "North Pole Live · Air mail #2");
  assert.equal(after.statement[0].delta, 200);
  assert.ok(
    after.audit.giftsMatch && after.audit.walletMatches && after.audit.balanced,
  );
  const publicView = await room({ viewer });
  assert.ok(!/reward|balance|Air mail/.test(JSON.stringify(publicView)));
}
