import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
export async function verifyMidnight(req) {
  const id = () => randomBytes(16).toString("hex"),
    viewer = id(),
    launch = id();
  async function room(body, status = 200) {
    const r = await req("/day/31/api/room", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    assert.equal(r.status, status);
    return r.json();
  }
  await room({ viewer: "bad" }, 422);
  const sent = await room({ viewer, launch });
  const retry = await room({ viewer, launch });
  assert.equal(sent.total, retry.total);
  const observer = await room({ viewer: id() });
  assert.ok(observer.flashes.some((f) => f.seq === sent.total));
  assert.ok(!JSON.stringify(observer).includes(viewer));
}
