import { Resource, databases, transaction, server } from "harper";
import { nodeWorkers } from "./lib/workers.js";
import { performance } from "node:perf_hooks";
import { WORKERS, validate, issueWorker } from "./lib/store.js";
const { SnowflakeClock: Clock } = databases.advent_day11;
const store = { Clock, transaction };
const json = (data) => ({ data, headers: { "Cache-Control": "no-store" } });
export class SnowflakeGenerate extends Resource {
  static path = "/day/11/api/generate";
  allowCreate() {
    return true;
  }
  async post(body) {
    const input = validate(await body);
    const started = performance.now();
    const assigned = nodeWorkers(server.hostname);
    const workers = (input.worker === "all" ? WORKERS : [input.worker]).map(
      (lane) => assigned[lane],
    );
    const batches = await Promise.all(
      workers.map((worker) => issueWorker(store, worker, input.count)),
    );
    const ids = batches.flatMap((batch) => batch.ids);
    return json({
      batches,
      total: ids.length,
      duplicates: ids.length - new Set(ids).size,
      generationMs: batches.reduce((sum, batch) => sum + batch.generationMs, 0),
      persistenceMs: batches.reduce(
        (sum, batch) => sum + batch.persistenceMs,
        0,
      ),
      serverMs: performance.now() - started,
      scope:
        "Three workers per node with exclusive, permanently assigned worker IDs; durable local record locks.",
    });
  }
}
export class SnowflakeRecent extends Resource {
  static path = "/day/11/api/recent";
  allowRead() {
    return true;
  }
  async get() {
    const rows = await Promise.all(
      nodeWorkers(server.hostname).map((worker) => Clock.get(`v1:${worker}`)),
    );
    return json({
      ids: rows.flatMap((row) => (row?.recent ? JSON.parse(row.recent) : [])),
    });
  }
}
