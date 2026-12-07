import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFile } from "node:fs/promises";
const source = await readFile(
  new URL("../examples/day-05-launch-lab/web/app.js", import.meta.url),
  "utf8",
);
function harness() {
  const nodes = new Map(),
    requests = [],
    intervals = [];
  const node = () => ({
    value: "",
    style: { setProperty() {} },
    classList: { toggle() {} },
    textContent: "",
    disabled: false,
    hidden: false,
    children: [],
    append(...children) {
      this.children.push(...children);
    },
    replaceChildren(...children) {
      this.children = children;
    },
    setAttribute() {},
  });
  const get = (id) => {
    if (!nodes.has(id)) nodes.set(id, node());
    return nodes.get(id);
  };
  get("#mode").value = "direct";
  get("#experiment").value = "explore";
  let now = 1000,
    serverRun;
  const record = (extra = {}) => ({
    id: "a".repeat(32),
    mode: "direct",
    attempts: 0,
    version: 1,
    limit: 12,
    expiresAt: 3601000,
    originReads: 0,
    cacheHits: 0,
    accepted: 0,
    rejected: 0,
    clickWrites: 0,
    cache: null,
    receipts: [],
    ...extra,
  });
  const context = vm.createContext({
    document: {
      querySelector: get,
      createElement: node,
      addEventListener() {},
      hidden: false,
    },
    location: { href: "http://localhost:10426/day/5/" },
    history: { replaceState() {} },
    URL,
    Map,
    Date: { now: () => now },
    performance: { now: () => now },
    setTimeout,
    clearTimeout,
    setInterval: (fn) => intervals.push(fn),
    EventSource: class {
      close() {}
    },
    fetch: async (path, options) => {
      const body = options ? JSON.parse(options.body) : null;
      requests.push({ path, body });
      if (path.endsWith("/start"))
        serverRun = record({ id: "b".repeat(32), mode: body.mode });
      return { ok: true, json: async () => serverRun };
    },
  });
  vm.runInContext(source, context);
  return {
    get,
    requests,
    record,
    draw(value) {
      serverRun = value;
      context.snapshot = value;
      vm.runInContext("draw(snapshot)", context);
    },
    advance(ms) {
      now += ms;
      intervals.forEach((fn) => fn());
    },
  };
}
test("starting a second run preserves the chosen cache strategy through busy rendering and live updates", async () => {
  const h = harness();
  h.draw(h.record({ attempts: 12, accepted: 8, rejected: 4 }));
  h.get("#mode").value = "ttl";
  h.get("#mode").onchange();
  h.draw(h.record({ attempts: 12, accepted: 8, rejected: 4 }));
  assert.equal(h.get("#mode").value, "ttl");
  await h.get("#start").onclick();
  assert.equal(
    h.requests.find((r) => r.path.endsWith("/start")).body.mode,
    "ttl",
  );
  assert.match(h.get("#active-mode").textContent, /15-second cache/);
  assert.equal(h.get("#one").disabled, false);
  assert.equal(h.get("#mode").disabled, false);
});
test("completion explains disabled controls and keeps restart available", () => {
  const h = harness();
  h.draw(h.record({ attempts: 12, accepted: 8, rejected: 4 }));
  for (const id of ["#one", "#sequence", "#change"])
    assert.equal(h.get(id).disabled, true);
  assert.equal(h.get("#start").disabled, false);
  assert.match(h.get("#start").textContent, /selected experiment/);
  assert.match(
    h.get("#run-status").textContent,
    /Experiment complete: 8 accepted, 4 deliberately rejected/,
  );
});
test("cache expiration updates locally and direct mode explains why there are no hits", () => {
  const h = harness();
  h.draw(h.record());
  assert.match(h.get("#cache-status").textContent, /No cache lookup/);
  h.draw(h.record({ mode: "ttl", cache: { version: 1, expiresAt: 16000 } }));
  assert.match(h.get("#cache-status").textContent, /expires in 15s/);
  h.advance(15000);
  assert.equal(h.get("#resolve").textContent, "Expired v1");
  assert.match(
    h.get("#cache-status").textContent,
    /next request reads storage/,
  );
  assert.equal(h.requests.length, 0);
});
test("admission exhaustion explains that rejected requests do not touch the cache", () => {
  const h = harness();
  h.draw(h.record({ attempts: 8, accepted: 8 }));
  assert.equal(h.get("#one").disabled, false);
  assert.match(
    h.get("#run-status").textContent,
    /4 requests remain.*do not read the cache/,
  );
  h.advance(3600000);
  assert.equal(h.get("#one").disabled, true);
  assert.match(h.get("#run-status").textContent, /expired/);
});

test("exploration stays usable after eight accepted requests and displays the larger allowance", () => {
  const h = harness();
  h.draw(
    h.record({ experiment: "explore", limit: 60, attempts: 9, accepted: 9 }),
  );
  assert.equal(h.get("#one").disabled, false);
  assert.equal(h.get("#attempts").textContent, "09 / 60");
  assert.match(h.get("#run-status").textContent, /51 requests remain/);
  h.draw(
    h.record({ experiment: "explore", limit: 60, attempts: 60, accepted: 60 }),
  );
  assert.equal(h.get("#one").disabled, true);
});
test("exploration pacing disables requests briefly and recovers without polling", () => {
  const h = harness();
  h.draw(h.record({ experiment: "explore", limit: 60, nextRequestAt: 2800 }));
  assert.equal(h.get("#one").disabled, true);
  assert.equal(h.get("#request-timer").hidden, false);
  assert.equal(h.get("#request-seconds").textContent, "2");
  h.advance(1800);
  assert.equal(h.get("#one").disabled, false);
  assert.equal(h.get("#request-timer").hidden, true);
});

test("selecting exploration does not disguise the existing legacy rejection run", () => {
  const h = harness();
  h.draw(h.record({ attempts: 12, accepted: 8, rejected: 4 }));
  assert.match(h.get("#active-mode").textContent, /Rejection demo/);
  assert.match(h.get("#experiment-note").textContent, /NEXT run/);
  assert.match(h.get("#start").textContent, /Start selected experiment/);
  h.get("#experiment").value = "rejection";
  h.get("#experiment").onchange();
  assert.match(h.get("#experiment-note").textContent, /next run/);
});
