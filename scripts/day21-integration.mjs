import assert from "node:assert/strict";
const base = "http://localhost:10426";
const call = async (path, body, status = 200) => {
  const response = await fetch(base + path, {
    ...(body
      ? {
          method: "POST",
          headers: { origin: base, "content-type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  assert.equal(response.status, status);
  if (status === 200) return response.json();
};
const ops = "/day/21/api/state",
  command = "/day/21/api/command";
assert.match(
  await (await fetch(base + "/day/16/live/")).text(),
  /id="monitor"/,
);
await call(
  command,
  { action: "order", count: 1000000, line: "wood", delay: 0 },
  400,
);
const before = await call(ops);
const order = await call(command, {
  action: "order",
  count: 1,
  line: "bear",
  delay: 10,
});
assert.ok(order.jobs.some((x) => x.order === order.order && x.owner === null));
await new Promise((resolve) => setTimeout(resolve, 3200));
const live = await call("/day/16/api/factory");
assert.ok(live.now > before.now && live.raw.length > 0);
assert.equal(live.raw.at(-1).readings.length, 9);
assert.equal(live.jobs, undefined);
assert.equal((await call(ops)).orders, order.orders);
console.log(
  "Day 21 operations and Day 16 live telemetry share one saved shift.",
);

// Verify actual Pulse storage and stream delivery on the isolated local instance.
for (const day of [16, 21]) {
  const page = await (await fetch(base + "/day/" + day + "/")).text();
  assert(page.includes("/day/20/presence.js"));
  assert(page.includes("/day/" + day + "/assets/social-preview-v1.png"));
  await call("/day/20/api/presence", {
    day,
    tab: crypto.randomUUID().replaceAll("-", ""),
  });
}
const stream = await fetch(base + "/day/20/api/feed", {
  headers: { accept: "text/event-stream" },
  signal: AbortSignal.timeout(12000),
});
assert.equal(stream.status, 200);
let buffer = "",
  scheduled = false,
  active = false;
for await (const chunk of stream.body.pipeThrough(new TextDecoderStream())) {
  const lines = (buffer + chunk).split("\n");
  buffer = lines.pop();
  for (const line of lines) {
    if (!line.startsWith("data:")) continue;
    const frame = JSON.parse(line.slice(5));
    scheduled ||= frame.events.some(
      (e) =>
        e.day === 21 &&
        e.name === "Schedule toys" &&
        e.status === 200 &&
        e.at >= before.now,
    );
    active ||= Boolean(frame.presence[21]?.local && frame.presence[16]?.local);
  }
  if (scheduled && active) break;
}
assert(
  scheduled && active,
  "Pulse should report both active pages and a scheduled order",
);

// Local Harper runs both independent workshop keys in the same process.
const regional = async (path, region, command) => {
  const response = await fetch(base + path, {
    headers: {
      origin: base,
      "content-type": "application/json",
      "x-workshop": region,
    },
    ...(command ? { method: "POST", body: JSON.stringify(command) } : {}),
  });
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.region, region);
  return data;
};
const central = await regional(ops, "central");
const west = await regional(ops, "west");
const change = await regional(command, "west", {
  action: "speed",
  station: 0,
  speed: 75,
});
assert.equal(change.f.machines[0].targetSpeed, 75);
assert.equal(
  (await regional("/day/16/api/factory", "west")).f.machines[0].targetSpeed,
  75,
);
assert.equal(
  (await regional(ops, "central")).f.machines[0].targetSpeed,
  central.f.machines[0].targetSpeed,
);
assert.equal((await regional(ops, "west")).orders, west.orders);
console.log(
  "Regional workshop state is isolated and both views honor the session.",
);
