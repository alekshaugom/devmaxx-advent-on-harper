import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
export async function verifyVillage(req) {
  const viewer = randomBytes(16).toString("hex");
  const room = async (body, status = 200) => {
    const r = await req("/day/27/api/room", {
      method: "POST",
      headers: { "content-type": "application/json" },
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
}
