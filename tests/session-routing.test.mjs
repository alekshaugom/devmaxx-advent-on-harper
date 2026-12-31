import assert from "node:assert/strict";
import test from "node:test";
import {
  primary,
  secondary,
  ownsSessions,
  sessionLock,
} from "../shared/session-owner.js";
import { forwardSession, sessionMessage } from "../hub/session-routing.js";
import { installSecurity } from "../hub/security.js";

test("Session locks and background workers have only one Fabric owner", () => {
  for (const host of [primary, "advent-local"]) {
    assert(ownsSessions(host));
    assert.deepEqual(sessionLock(host, 3000), { scope: "node", timeout: 3000 });
  }
  for (const host of [secondary, "unknown", undefined]) {
    assert(!ownsSessions(host));
    assert.throws(() => sessionLock(host, 3000), { statusCode: 503 });
  }
});
test("West relays only the credentials for the requested demo and keeps chat cookies private", async () => {
  const credential = "sb_customer=" + "a".repeat(24) + "." + "b".repeat(48);
  const headers = new Headers({
    cookie: credential + "; unrelated=no",
    "x-dispatch-key": "private",
    authorization: "unrelated",
    "content-type": "application/json",
  });
  for (const path of [
    "/day/2/api/request",
    "/day/6/api/post",
    "/day/6/api/state",
    "/day/7/api/action",
    "/day/8/api/action",
  ]) {
    const req = { pathname: path, method: "POST", body: "{}", headers };
    const result = await forwardSession(
      req,
      secondary,
      async (url, options) => {
        assert.equal(url, "https://" + primary + path);
        assert.equal(options.redirect, "error");
        assert.equal(
          options.headers.get("cookie"),
          path.includes("/7/") ? credential : null,
        );
        assert.equal(
          options.headers.get("x-dispatch-key"),
          path.includes("/8/") ? "private" : null,
        );
        assert(!options.headers.has("authorization"));
        return new Response("{}", {
          headers: {
            "set-cookie": credential + "; HttpOnly",
            "retry-after": "2",
            "x-ratelimit-limit": "5",
          },
        });
      },
    );
    assert.equal(
      result.headers["Set-Cookie"],
      path.includes("/7/") ? credential + "; HttpOnly" : undefined,
    );
    assert.equal(result.headers["retry-after"], "2");
    assert.equal(result.headers["x-ratelimit-limit"], "5");
    assert.equal(await forwardSession(req, primary, assert.fail), null);
    assert.equal(
      (
        await forwardSession(req, secondary, async () => {
          throw Error("network");
        })
      ).status,
      503,
    );
  }
  for (const pathname of [
    "/status",
    "/day/2/api/alerts",
    "/day/6/api/thread/../status",
    "/day/6/api/photo/private",
    "/day/7/api/../../status",
    "/day/8/api/state/bad",
    "/day/9/api/action",
  ])
    assert.equal(
      await forwardSession({ pathname }, secondary, assert.fail),
      null,
    );
});
test("Failed session requests conceal internal errors but retain validation and rate-limit responses", async () => {
  let handle;
  installSecurity({
    hostname: primary,
    http(handler) {
      handle = handler;
    },
  });
  for (const pathname of [
    "/day/2/api/session",
    "/day/6/api/state",
    "/day/7/api/start",
    "/day/8/api/start",
  ]) {
    const req = {
      pathname,
      ip: "local",
      method: "GET",
      headers: new Headers(),
    };
    for (const status of [423, 500, 503]) {
      for (const next of [
        async () => ({ status, body: "LOCK_UNAVAILABLE internal.host" }),
        async () => {
          throw Object.assign(Error("internal.host"), { statusCode: status });
        },
      ]) {
        const res = await handle(req, next);
        assert.equal(res.status, status);
        assert.equal(JSON.parse(res.body).title, sessionMessage(pathname));
        assert.doesNotMatch(res.body, /LOCK_UNAVAILABLE|internal.host/);
      }
    }
    for (const status of [403, 410, 429])
      assert.equal(
        (await handle(req, async () => ({ status, body: "expected" }))).body,
        "expected",
      );
  }
});
