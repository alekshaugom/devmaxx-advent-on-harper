import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  EPOCH,
  MAX_ID,
  MAX_TIME,
  pack,
  unpack,
  parseId,
  Generator,
  experiment,
} from "../examples/day-11-snowflake-factory/lib/generator.js";
import {
  issueWorker,
  validate,
} from "../examples/day-11-snowflake-factory/lib/store.js";
// Browser module imports the packaged generator sibling; its source is shared by packaging.
import { readFile } from "node:fs/promises";
const crystalSource = (
  await readFile(
    new URL(
      "../examples/day-11-snowflake-factory/web/crystal.js",
      import.meta.url,
    ),
    "utf8",
  )
).replace(
  /['"]\.\/generator\.js['"]/,
  JSON.stringify(
    new URL(
      "../examples/day-11-snowflake-factory/lib/generator.js",
      import.meta.url,
    ).href,
  ),
);
const { crystalCode, crystalSVG } = await import(
  "data:text/javascript;base64," + Buffer.from(crystalSource).toString("base64")
);
test("Day 11 exact 63-bit round trip, limits and JSON precision", () => {
  assert.equal(pack(EPOCH, 0, 0), "0");
  assert.equal(pack(EPOCH + MAX_TIME, 1023, 4095), MAX_ID.toString());
  for (const offset of [0, 1, 2 ** 32, MAX_TIME])
    for (const worker of [0, 1, 1023])
      for (const sequence of [0, 1, 4095]) {
        const p = unpack(pack(EPOCH + offset, worker, sequence));
        assert.deepEqual(
          [p.elapsed, p.worker, p.sequence],
          [offset, worker, sequence],
        );
      }
  for (const value of [
    "01",
    "-1",
    "1e3",
    "1.0",
    " ",
    MAX_ID + 1n,
    "9223372036854775808",
    "<svg>",
    1,
    9007199254740993n,
  ])
    assert.throws(() => parseId(value));
  assert.throws(() => pack(EPOCH - 1, 0, 0));
  assert.throws(() => pack(EPOCH + MAX_TIME + 1, 0, 0));
  assert.throws(() => pack(EPOCH, 1024, 0));
  assert.throws(() => pack(EPOCH, 0, 4096));
});
test("Day 11 sequence overflow and rollback fail without corrupting generator state", () => {
  const g = new Generator(2),
    t = EPOCH + 500;
  const ids = Array.from({ length: 4096 }, () => g.next(t));
  assert.equal(new Set(ids).size, 4096);
  assert.throws(() => g.next(t), { code: "SEQUENCE_FULL" });
  assert.throws(() => g.next(t - 5), { code: "CLOCK_BACKWARD" });
  assert.equal(unpack(g.next(t + 1)).sequence, 0);
  assert.equal(g.lastMs, t + 1);
  assert.ok(ids.every((id, i) => i === 0 || BigInt(id) > BigInt(ids[i - 1])));
});
test("Day 11 each failure scenario actually repeats an unsafe ID and protects the next", () => {
  for (const kind of ["rollback", "burst", "worker"]) {
    const r = experiment(kind);
    assert.equal(r.duplicate, true);
    assert.equal(r.before, r.unsafe);
    assert.notEqual(r.before, r.after);
    assert.ok(r.blocked);
  }
});
test("Day 11 all 63 one-bit changes alter geometry, not only the SVG label", () => {
  const paths = (id) =>
    crystalSVG(id)
      .match(/d="[^"]+"/g)
      .join("");
  const zero = paths("0");
  const seen = new Set([zero]);
  for (let bit = 0n; bit < 63n; bit++) {
    const shape = paths((1n << bit).toString());
    assert.notEqual(shape, zero);
    assert.ok(!seen.has(shape));
    seen.add(shape);
  }
  assert.equal(crystalSVG("1"), crystalSVG("1"));
  assert.throws(() => crystalSVG("<script>"));
});
test("Day 11 reversible shape encoding recovers every field and all sequence values are unique", () => {
  const fieldSpecs = [
    ["time", 41, 1099511627791n],
    ["worker", 10, 613n],
    ["sequence", 12, 2531n],
  ];
  function inverse(a, m) {
    let x = 1n;
    for (let i = 0; i < 64; i++) x = (x * (2n - a * x)) % m;
    return (x + m) % m;
  }
  const shapes = new Set();
  for (let seq = 0; seq < 4096; seq++) {
    const id = pack(EPOCH + 12345678901, seq % 1024, seq),
      code = crystalCode(id),
      p = unpack(id);
    for (const [name, bits, multiplier] of fieldSpecs) {
      const encoded = BigInt(
        "0b" +
          code
            .filter((c) => c.field === name)
            .map((c) => c.value.toString(2).padStart(c.width, "0"))
            .join(""),
      );
      assert.equal(
        Number(
          (encoded * inverse(multiplier, 1n << BigInt(bits))) %
            (1n << BigInt(bits)),
        ),
        p[name === "time" ? "elapsed" : name],
      );
    }
    const shape = crystalSVG(id)
      .match(/d="[^"]+"/g)
      .join("");
    const hash = createHash("sha256").update(shape).digest("hex");
    assert.ok(!shapes.has(hash));
    shapes.add(hash);
  }
});
function fakeStore() {
  const rows = new Map();
  let tail = Promise.resolve();
  return {
    rows,
    Clock: {
      async lock(id, options) {
        assert.equal(options.scope, "node");
        let value = { ...(rows.get(id) || {}) };
        return {
          ...value,
          update(data) {
            Object.assign(this, data);
          },
          async save() {
            rows.set(id, {
              lastMs: this.lastMs,
              recent: this.recent,
              revision: this.revision,
            });
          },
        };
      },
    },
    transaction: async (_, fn) => {
      let release;
      const old = tail;
      tail = new Promise((r) => (release = r));
      await old;
      try {
        return await fn();
      } finally {
        release();
      }
    },
  };
}
test("Day 11 persisted timestamp prevents repeats across generator restarts and concurrent batches", async () => {
  const store = fakeStore();
  let time = EPOCH + 1000;
  const sleep = async (ms) => {
    time += ms;
  };
  const runs = await Promise.all(
    Array.from({ length: 8 }, () =>
      issueWorker(store, 0, 128, () => time, sleep),
    ),
  );
  const ids = runs.flatMap((r) => r.ids);
  assert.equal(new Set(ids).size, 1024);
  assert.equal(store.rows.size, 1);
  assert.equal(JSON.parse(store.rows.get("v1:0").recent).length, 12);
  const restart = await issueWorker(store, 0, 1, () => time, sleep);
  assert.ok(!ids.includes(restart.ids[0]));
  assert.equal(JSON.parse(store.rows.get("v1:0").recent).length, 12);
  time -= 1000;
  await assert.rejects(
    issueWorker(store, 0, 1, () => time, sleep),
    { code: "CLOCK_BACKWARD" },
  );
});
test("Day 11 request bounds", () => {
  for (const bad of [
    null,
    [],
    {},
    { worker: 4, count: 1 },
    { worker: 0, count: 4096 },
    { worker: "0", count: 1 },
    { worker: 0, count: 1, reset: true },
  ])
    assert.throws(() => validate(bad));
  assert.deepEqual(validate({ worker: "all", count: 128 }), {
    worker: "all",
    count: 128,
  });
});

test("permanent node assignments separate simultaneous IDs and fail closed", async () => {
  const { nodeWorkers } =
    await import("../examples/day-11-snowflake-factory/lib/workers.js");
  const hosts = [
    "advent-local",
    "1ir-us-central1-a-1.2026.devmaxx-advent.harperfabric.com",
    "4hw-us-west4-a-1.2026.devmaxx-advent.harperfabric.com",
  ];
  const workers = hosts.flatMap(nodeWorkers);
  assert.equal(new Set(workers).size, 9);
  const ids = workers.flatMap((worker) => {
    const generator = new Generator(worker);
    return Array.from({ length: 128 }, () => generator.next(EPOCH + 1000));
  });
  assert.equal(new Set(ids).size, 1152);
  for (const host of [
    undefined,
    "localhost",
    "new-node",
    "2026.devmaxx-advent.harperfabric.com",
  ]) {
    assert.throws(
      () => nodeWorkers(host),
      (error) => error.code === "WORKER_UNASSIGNED",
    );
  }
});
