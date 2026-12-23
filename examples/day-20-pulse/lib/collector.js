import { stateFor } from "./location.js";
import { databases, server } from "harper";
import { createHash, randomUUID } from "node:crypto";
import { classify, hop, regionOf, summarize } from "./model.js";
export const region = regionOf(server.hostname);
const { PulseBatch: Batch, PulseTab: Tab } = databases.advent_day20;
export const digest = (value) =>
  createHash("sha256").update(value).digest("hex");
export function owner(cookie) {
  const token = /(?:^|;\s*)pulse_follow=([a-f0-9]{32})(?:;|$)/.exec(
    cookie || "",
  )?.[1];
  return token && digest(token);
}
let pending,
  writing = false;
async function flush() {
  if (writing) {
    setTimeout(flush, 1000);
    return;
  }
  const batch = pending;
  pending = null;
  writing = true;
  try {
    const id = randomUUID();
    await Batch.put(id, { id, at: Date.now(), payload: JSON.stringify(batch) });
  } catch {
    /* Drop an unavailable batch instead of retrying on the request path. */
  } finally {
    writing = false;
  }
}
// Keep idle market checks out of the event stream. A worker writes at most
// one small anonymous counter batch per ten seconds of polling.
let checks
function countCheck(status,elapsed){
 if(!checks){
  checks={region,count:0,total:0,samples:[],polls:0,pollMs:0,pollErrors:0}
  setTimeout(async()=>{
   const batch=checks
   checks=null
   const id=randomUUID()
   try{await Batch.put(id,{id,at:Date.now(),payload:JSON.stringify(batch)})}catch{/* optional telemetry */}
  },10000).unref?.()
 }
 checks.polls++
 checks.pollMs+=Math.round(elapsed*10)/10
 if(status>=400)checks.pollErrors++
}
export function observe(request, action, status, elapsed, peerHost) {
  if (
    !region ||
    request.headers.get("x-advent-relay") === "1" ||
    request.headers.get("x-commons-relay") === "1" ||
    request.headers.get("x-midnight-relay") === "1" ||
    request.headers.get("x-village-relay") === "1" ||
    request.headers.get("x-drive-relay") === "1" ||
    request.headers.get("x-folio-relay") === "1"
  )
    return;
  if(request.pathname==="/day/29/api/market"&&request.method==="POST"&&action==="view")return countCheck(status,elapsed)
  if (request.pathname === "/day/20/api/presence" && status !== 200) return;
  const label = classify(
    request.pathname,
    request.method,
    action,
    request.headers.get("x-advent-day"),
  );
  record(label, request.headers, status, elapsed, request, regionOf(peerHost));
}
export function observeFolio(headers, action, status, elapsed, ip, peer) {
  record(
    classify("/day/18/api/sync", "POST", action),
    headers,
    status,
    elapsed,
    { ip },
    peer,
  );
}
function record(label, headers, status, elapsed, context, peer) {
  if (!region || !label) return;
  if (!pending) {
    pending = { region, count: 0, total: 0, samples: [] };
    setTimeout(flush, 750);
  }
  pending.count++;
  pending.total += Math.round(elapsed * 10) / 10;
  if (pending.samples.length >= 32) return;
  const [day, name] = label;
  const workshop = context.pathname === "/day/21/api/command" ? headers.get("x-workshop") : null;
  pending.samples.push({
    id: randomUUID(),
    at: Date.now(),
    day,
    name,
    ...(["central","west"].includes(workshop) ? {workshop} : {}),
    ...hop(region, peer),
    state: stateFor(context),
    status,
    ms: Math.round(elapsed * 10) / 10,
    tag: owner(headers?.get?.("cookie") ?? headers?.cookie),
  });
}
async function recent(Table, since, limit) {
  const rows = [];
  for await (const row of Table.search({
    conditions: [
      { attribute: "at", comparator: "greater_than_equal", value: since },
    ],
    sort: { attribute: "at", descending: true },
    limit,
  }))
    rows.push(row);
  return rows;
}
let cached,
  expires = 0;
export function snapshot() {
  const now = Date.now();
  if (!cached || now >= expires) {
    expires = Infinity;
    cached = Promise.all([
      recent(Batch, now - 60000, 512),
      recent(Tab, now - 65000, 501),
    ])
      .then(([rows, tabs]) => ({
        ...summarize(
          rows.map((r) => JSON.parse(r.payload)),
          tabs.slice(0, 500),
          now,
        ),
        region,
        limited: tabs.length > 500 || rows.length === 512,
        now,
      }))
      .finally(() => {
        expires = Date.now() + 850;
      });
  }
  return cached;
}
