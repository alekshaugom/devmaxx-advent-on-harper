import test from "node:test";
import assert from "node:assert/strict";
import {
  append,
  active,
  TTL,
  messageInput,
} from "../examples/day-07-switchboard/lib/domain.js";
const id = "12345678-1234-1234-1234-123456789012";
test("chat retries keep sequence and expiry; different content conflicts", () => {
  const room = { messages: [], expiresAt: 1 };
  const first = append(room, "customer", { id, text: "Hello" }, 100);
  assert.equal(first.seq, 1);
  assert.equal(room.expiresAt, 100 + TTL);
  assert.equal(append(room, "customer", { id, text: "Hello" }, 200), first);
  assert.equal(room.expiresAt, 100 + TTL);
  assert.throws(
    () => append(room, "customer", { id, text: "Changed" }, 200),
    /already used/,
  );
  assert.equal(append(room, "support", { id, text: "Reply" }, 200).seq, 2);
});
test("chat expiration, ended state, UTF-8 bounds, and send budget", () => {
  assert.equal(active({ expiresAt: 100 }, 100), false);
  assert.equal(active({ expiresAt: 101 }, 100), true);
  assert.throws(() => messageInput({ id, text: "😀".repeat(501) }), /2,000/);
  assert.throws(
    () => append({ messages: [], ended: true }, "customer", { id, text: "Hi" }),
    /ended/,
  );
  const room = { messages: [] };
  for (let n = 0; n < 30; n++)
    append(
      room,
      "customer",
      {
        id: `${String(n).padStart(8, "0")}-1234-1234-1234-123456789012`,
        text: "Hi",
      },
      100,
    );
  assert.throws(
    () => append(room, "customer", { id, text: "Hi" }, 100),
    /wait/,
  );
  assert.equal(append(room, "customer", { id, text: "Hi" }, 60100).seq, 31);
});
