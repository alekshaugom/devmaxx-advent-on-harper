import test from "node:test";
import assert from "node:assert/strict";
import {
  rangeFor,
  networkLimit,
  pacedBlob,
  reportInput,
} from "../examples/day-12-premiere/lib/delivery.js";
import {
  premiereModel,
  deliveryCost,
} from "../examples/day-12-premiere/web/model.js";
import { requestClass } from "../hub/security.js";
test("Day 12 range requests handle suffixes, clipping and invalid ranges", () => {
  assert.equal(rangeFor(null, 100), null);
  assert.deepEqual(rangeFor("bytes=10-19", 100), {
    start: 10,
    end: 19,
    length: 10,
  });
  assert.deepEqual(rangeFor("bytes=-10", 100), {
    start: 90,
    end: 99,
    length: 10,
  });
  assert.deepEqual(rangeFor("bytes=95-999", 100), {
    start: 95,
    end: 99,
    length: 5,
  });
  for (const value of [
    "bytes=100-",
    "bytes=-0",
    "bytes=9-3",
    "bytes=0-1,3-4",
    "bytes=-",
    "cats=0-1",
    "bytes=999999999999999999999-",
  ])
    assert.equal(rangeFor(value, 100), false, value);
});
test("Day 12 experiment validates speed and streams identical bytes over elapsed time", async () => {
  assert.equal(networkLimit(null), 0);
  assert.equal(networkLimit("2"), 2);
  for (const x of ["-1", "100", "NaN"]) assert.throws(() => networkLimit(x));
  const input = new Uint8Array(64000).map((_, i) => i % 251);
  let released = 0;
  const start = performance.now();
  const received = [];
  for await (const chunk of pacedBlob(new Blob([input]), 2, () => released++))
    received.push(chunk);
  assert.deepEqual(Buffer.concat(received), Buffer.from(input));
  assert.ok(performance.now() - start >= 240);
  assert.equal(released, 1);
});
test("Day 12 measurement records reject hostile sizes and nonfinite numbers", () => {
  const report = {
    id: "a".repeat(32),
    startupMs: 2200,
    stallMs: 0,
    playedSeconds: 10,
    segments: 3,
    bytes: 123456,
    quality: 360,
  };
  assert.equal(
    JSON.parse(reportInput(report).payload).source,
    "browser-reported",
  );
  for (const bad of [
    { id: "../x" },
    { bytes: Infinity },
    { startupMs: -1 },
    { quality: 99999 },
    { segments: "1" },
  ])
    assert.throws(() => reportInput({ ...report, ...bad }));
});
test("Day 12 exercise model demonstrates shield, adaptation and segment tradeoffs", () => {
  const good = premiereModel();
  assert.equal(good.startup, 2.5);
  assert.equal(good.stall, 0);
  assert.equal(good.peakOrigin, 0.024);
  assert.equal(good.cost, 112372);
  assert.deepEqual(good.checks, [true, true, true, true]);
  assert.equal(deliveryCost(2700000), 81670);
  const edge = premiereModel({ delivery: "edge" });
  assert.equal(edge.peakOrigin, 72);
  assert.equal(edge.checks[2], false);
  assert.ok(premiereModel({ delivery: "origin" }).stall > 90);
  assert.ok(premiereModel({ ladder: "one" }).stall > 1);
  assert.equal(premiereModel({ segment: 10 }).checks[1], false);
  assert.ok(premiereModel({ segment: 2 }).requests > good.requests);
  assert.equal(premiereModel({ budget: 100000 }).checks[3], false);
});
test("Day 12 traffic stays isolated and assets are explicitly allowlisted", () => {
  assert.equal(
    requestClass({
      pathname: "/day/12/media/version--240p-000.ts",
      method: "GET",
    }),
    "premiereMedia",
  );
  assert.equal(
    requestClass({ pathname: "/day/12/api/measurements", method: "POST" }),
    "premiereWrite",
  );
  assert.equal(
    requestClass({ pathname: "/day/12/vendor/hls.min.js", method: "GET" }),
    "static",
  );
  assert.equal(
    requestClass({ pathname: "/day/12/lib/media/original.mp4", method: "GET" }),
    "action",
  );
});
