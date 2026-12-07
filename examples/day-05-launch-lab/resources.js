import { Resource, databases, transaction } from "harper";
import { randomBytes } from "node:crypto";
import {
  LIMIT,
  admitRequest,
  policy,
  fail,
  input,
  admitBudget,
  resolveCopy,
} from "./lib/domain.js";
const { LaunchRun, LaunchDestination, LaunchClick, LaunchBudget } =
  databases.advent_day05;
const json = (data, status = 200) => ({
  status,
  data,
  headers: { "Cache-Control": "no-store" },
});
async function budget() {
  const row = await LaunchBudget.lock("shared", { timeout: 3000 });
  row.update({
    payload: JSON.stringify(
      admitBudget(row.payload ? JSON.parse(row.payload) : {}),
    ),
  });
  await row.save();
}
async function load(id) {
  const row = await LaunchRun.lock(id, { timeout: 3000 });
  if (!row.payload) fail("Run expired. Start a new run.", 404);
  const run = JSON.parse(row.payload);
  if (Date.now() > run.expiresAt) fail("Run expired.", 410);
  return { row, run };
}
const view = (run) => ({
  ...run,
  cache: run.cache
    ? { version: run.cache.version, expiresAt: run.cache.expiresAt }
    : null,
  ...policy(run),
});
export class LaunchStart extends Resource {
  static path = "/day/5/api/start";
  allowCreate() {
    return true;
  }
  async post(body) {
    const { mode, experiment } = input(await body, "start");
    // Admission has its own transaction so its lock cannot fix the run's
    // replication clock before the run's previous holder version is known.
    await transaction({}, budget);
    return transaction({}, async () => {
      const id = randomBytes(16).toString("hex"),
        now = Date.now();
      const run = {
        id,
        mode,
        experiment,
        version: 1,
        startedAt: now,
        expiresAt: now + 3600000,
        attempts: 0,
        accepted: 0,
        rejected: 0,
        originReads: 0,
        cacheHits: 0,
        clickWrites: 0,
        controlWrites: 0,
        receipts: [],
        cache: null,
      };
      await LaunchDestination.put(id, {
        id,
        version: 1,
        destination: "/day/5/destination/1",
      });
      await LaunchRun.put(id, { id, payload: JSON.stringify(run) });
      return json(view(run), 201);
    });
  }
}
export class LaunchAttempt extends Resource {
  static path = "/day/5/api/request";
  allowCreate() {
    return true;
  }
  async post(body) {
    const { run: id } = input(await body, "request");
    // Admission has its own transaction so its lock cannot fix the run's
    // replication clock before the run's previous holder version is known.
    await transaction({}, budget);
    return transaction({}, async () => {
      const { row, run } = await load(id);
      if (run.attempts >= policy(run).limit)
        fail("This run is complete. Start another comparison.", 409);
      const start = performance.now(),
        now = Date.now();
      if (run.experiment === "explore") admitRequest(run, now);
      run.attempts++;
      // A tiny explicit admission policy demonstrates rejection without applying pressure.
      const allowed = run.accepted < policy(run).allowance;
      let click;
      let receipt = {
        number: run.attempts,
        at: now,
        status: allowed ? 302 : 429,
      };
      if (allowed) {
        const needsOrigin =
          run.mode === "direct" || !run.cache || now >= run.cache.expiresAt;
        const origin = needsOrigin ? await LaunchDestination.get(id) : null;
        if (needsOrigin) run.originReads++;
        const { hit, copy, stale } = resolveCopy(run, origin, now);
        if (hit) run.cacheHits++;
        if (run.mode !== "direct") run.cache = copy;
        const clickId = `${id}:${run.attempts}`;
        click = { id: clickId, run: id, version: copy.version, createdAt: now };
        run.accepted++;
        run.clickWrites++;
        receipt = {
          ...receipt,
          source: hit ? "cache" : "origin",
          version: copy.version,
          stale,
          destination: copy.destination,
          clickId,
        };
      } else {
        run.rejected++;
        receipt.source = "admission policy";
      }
      receipt.handlerMs = Math.round((performance.now() - start) * 100) / 100;
      run.receipts.push(receipt);
      row.update({ payload: JSON.stringify(run) });
      // Save the held record first; the click remains atomic with this update.
      await row.save();
      if (click) await LaunchClick.put(click.id, click);
      return json({ ...view(run), receipt });
    });
  }
}
export class LaunchChange extends Resource {
  static path = "/day/5/api/change";
  allowCreate() {
    return true;
  }
  async post(body) {
    const { run: id } = input(await body, "change");
    // Admission has its own transaction so its lock cannot fix the run's
    // replication clock before the run's previous holder version is known.
    await transaction({}, budget);
    return transaction({}, async () => {
      const { row, run } = await load(id);
      if (run.version >= 3)
        fail("Two changes per run are enough to compare freshness.", 409);
      run.version++;
      run.controlWrites++;
      if (run.mode === "invalidate") run.cache = null;
      row.update({ payload: JSON.stringify(run) });
      await row.save();
      await LaunchDestination.put(id, {
        id,
        version: run.version,
        destination: `/day/5/destination/${run.version}`,
      });
      return json(view(run));
    });
  }
}
export class LaunchState extends Resource {
  static path = "/day/5/api/state/:id";
  allowRead() {
    return true;
  }
  async get() {
    const id = this.getId();
    if (!/^[a-f0-9]{32}$/.test(id)) fail("Invalid run.");
    const row = await LaunchRun.get(id);
    if (!row) fail("Run not found.", 404);
    const run = JSON.parse(row.payload);
    let persistedClicks = 0;
    for await (const c of LaunchClick.search({
      conditions: [{ attribute: "run", value: id }],
      limit: LIMIT,
    }))
      persistedClicks++;
    return json({ ...view(run), persistedClicks });
  }
}
let streams = 0;
export class LaunchLive extends Resource {
  static path = "/day/5/api/events/:id";
  allowRead() {
    return true;
  }
  connect() {
    const id = this.getId(),
      context = this.getContext();
    if (!/^[a-f0-9]{32}$/.test(id)) fail("Invalid run.");
    if (streams >= 8) fail("Live views are busy.", 429);
    return (async function* () {
      streams++;
      let it, timer;
      const close = () => it?.return?.();
      try {
        it = (await LaunchRun.subscribe({ omitCurrent: true }))[
          Symbol.asyncIterator
        ]();
        timer = setTimeout(close, 60000);
        context.signal?.addEventListener("abort", close, { once: true });
        yield { data: { ready: true } };
        while (true) {
          const e = await it.next();
          if (e.done) break;
          if (e.value.id === id) yield { data: { changed: true } };
        }
      } finally {
        clearTimeout(timer);
        context.signal?.removeEventListener("abort", close);
        await close();
        streams--;
      }
    })();
  }
}
export class LaunchLanding extends Resource {
  static path = "/day/5/destination/:id";
  allowRead() {
    return true;
  }
  get() {
    const id = this.getId();
    if (!/^[123]$/.test(id)) fail("Missing destination.", 404);
    return {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
      },
      body: `<!doctype html><html lang="en"><meta name="viewport" content="width=device-width"><title>Destination ${id}</title><link rel="stylesheet" href="/day/5/style.css"><main><h1>Destination version ${id}</h1><p>This is a local destination used by the launch lab. No external traffic was generated.</p><a href="/day/5/">Back to the lab</a></main></html>`,
    };
  }
}
