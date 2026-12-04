import test from "node:test";
import assert from "node:assert/strict";
import { Readable } from "node:stream";
import {
  validate,
  budgetAllows,
  TOTAL_BYTES,
} from "../examples/day-04-papertrail/lib/input.js";
import { installSecurity } from "../hub/security.js";
const input = (text) => ({ title: "Example", text, ttl: 86400 });
test("Papertrail enforces actual UTF-8 bytes and preserves code as text", () => {
  assert.equal(validate(input("a".repeat(65536)), "create").text.length, 65536);
  assert.throws(() => validate(input("😀".repeat(16385)), "create"), {
    statusCode: 413,
  });
  assert.equal(
    validate(input("<script>alert(1)</script>"), "create").text,
    "<script>alert(1)</script>",
  );
  for (const value of [
    null,
    [],
    input(""),
    input("\0"),
    { ...input("x"), ttl: 1 },
  ])
    assert.throws(() => validate(value, "create"));
});
test("Papertrail accepts credential-shaped example text without scanning", () => {
  const text = 'password = "example-not-a-real-secret"';
  assert.equal(validate(input(text), "create").text, text);
});
test("Papertrail budget rejects admission beyond size and count bounds", () => {
  assert.equal(budgetAllows(TOTAL_BYTES - 10, 1999, 10), true);
  assert.equal(budgetAllows(TOTAL_BYTES - 10, 1999, 11), false);
  assert.equal(budgetAllows(0, 2000, 1), false);
});
test("Papertrail ingress bounds chunked requests, preserves other days, validates before downstream", async () => {
  let handler;
  installSecurity({
    http(fn) {
      handler = fn;
    },
  });
  const req = (body, path = "/day/4/api/create") => ({
    pathname: path,
    method: "POST",
    ip: "test",
    headers: new Headers({ "content-type": "application/json" }),
    body: Readable.from(body),
  });
  let passed = false;
  const valid = JSON.stringify(input("x".repeat(65536)));
  assert.equal(
    (
      await handler(req([valid]), async () => {
        passed = true;
        return { status: 201 };
      })
    ).status,
    201,
  );
  assert.ok(passed);
  assert.equal(
    (
      await handler(req(["x".repeat(200001), "x".repeat(200000)]), () =>
        assert.fail(),
      )
    ).status,
    413,
  );
  assert.equal(
    (
      await handler(req([JSON.stringify(input("x".repeat(65537)))]), () =>
        assert.fail(),
      )
    ).status,
    413,
  );
  assert.equal(
    (
      await handler(req(["x".repeat(8193)], "/day/1/api/links"), () =>
        assert.fail(),
      )
    ).status,
    413,
  );
});

test("saved paste lookup is bounded and requires a separate capability for every link", () => {
  const link = { id: "a".repeat(32), key: "b".repeat(48) };
  assert.deepEqual(validate({ links: [{ ...link, extra: true }] }, "list"), {
    links: [link],
  });
  assert.throws(() => validate({ links: [{ id: link.id }] }, "list"), {
    statusCode: 403,
  });
  assert.throws(() => validate({ links: Array(101).fill(link) }, "list"), {
    statusCode: 400,
  });
  assert.throws(() => validate({ links: [null] }, "list"), { statusCode: 400 });
});

import {
  visibleUsage,
  visibleAdmissions,
} from "../examples/day-04-papertrail/lib/usage.js";
test("approximate accounting recounts independent records and retains creation receipts after deletion", async () => {
  const now = Date.UTC(2026, 11, 4, 12, 0, 30);
  const receipts = [
    { createdAt: now },
    { createdAt: now - 60000 },
    { createdAt: now - 86400000 },
  ];
  assert.deepEqual(await visibleUsage([{ bytes: 65536 }, { bytes: 12 }]), {
    bytes: 65548,
    count: 2,
  });
  assert.deepEqual(await visibleUsage([]), { bytes: 0, count: 0 });
  assert.deepEqual(await visibleAdmissions(receipts, now), {
    minuteCount: 1,
    dayCount: 2,
  });
});
