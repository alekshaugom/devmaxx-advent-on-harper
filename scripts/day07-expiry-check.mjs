// Local-only expiry fixture: uses this repository's protected management socket,
// never exposes a time-travel or administrative endpoint in the public app.
import { request } from "node:http";
import { randomBytes, createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
const socketPath = fileURLToPath(
  new URL("../.harper/operations-server", import.meta.url),
);
const operation = (body) =>
  new Promise((resolve, reject) => {
    const req = request(
      {
        socketPath,
        path: "/",
        method: "POST",
        headers: { "Content-Type": "application/json" },
      },
      (res) => {
        let text = "";
        res.on("data", (chunk) => (text += chunk));
        res.on("end", () => {
          try {
            assert.equal(res.statusCode, 200, text);
            resolve(JSON.parse(text));
          } catch (e) {
            reject(e);
          }
        });
      },
    );
    req.on("error", reject);
    req.end(JSON.stringify(body));
  });
const id = randomBytes(12).toString("hex"),
  token = randomBytes(24).toString("hex");
const scope = { schema: "advent_day07", table: "SupportRoom" };
try {
  await operation({
    operation: "insert",
    ...scope,
    records: [
      {
        id,
        payload: JSON.stringify({
          id,
          customerHash: createHash("sha256").update(token).digest("hex"),
          expiresAt: Date.now() - 1,
          messages: [
            {
              id: "expiry-fixture",
              seq: 1,
              role: "customer",
              text: "Disposable expiry test",
              at: Date.now() - 86400000,
            },
          ],
        }),
      },
    ],
  });
  const headers = {
    Cookie: `sb_customer=${id}.${token}`,
    "Content-Type": "application/json",
  };
  assert.equal(
    (
      await fetch("http://localhost:10426/day/7/api/state/customer", {
        headers,
      })
    ).status,
    410,
  );
  assert.equal(
    (
      await fetch("http://localhost:10426/day/7/api/action", {
        method: "POST",
        headers,
        body: JSON.stringify({ role: "customer", action: "resume" }),
      })
    ).status,
    410,
  );
  const deadline = Date.now() + 65000;
  while (true) {
    const rows = await operation({
      operation: "search_by_hash",
      ...scope,
      hash_values: [id],
      get_attributes: ["id"],
    });
    if (!rows.length) break;
    if (Date.now() > deadline)
      throw Error("Expired fixture was not removed within 65 seconds.");
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  console.log(
    "PASS: expired chat cannot be read or revived; background cleanup physically removes its application record.",
  );
} finally {
  await operation({ operation: "delete", ...scope, hash_values: [id] });
}
