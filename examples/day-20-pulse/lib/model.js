export const hosts = {
  west: "4hw-us-west4-a-1.2026.devmaxx-advent.harperfabric.com",
  central: "1ir-us-central1-a-1.2026.devmaxx-advent.harperfabric.com",
  local: "advent-local",
};
export const regionOf = (hostname) =>
  Object.keys(hosts).find((key) => hosts[key] === hostname);
const routes = new Map(
  Object.entries({
    "1/links": "Create link",
    "2/request": "Check rate limit",
    "2/configure": "Configure bucket",
    "3/request": "Fetch product",
    "3/change": "Update product",
    "3/invalidate": "Invalidate cache",
    "4/create": "Create paste",
    "4/sample": "Load sample",
    "4/delete": "Delete paste",
    "5/start": "Start launch",
    "5/request": "Send traffic",
    "5/change": "Change rollout",
    "6/join": "Join feed",
    "6/post": "Publish post",
    "6/comment": "Add comment",
    "6/like": "Like post",
    "6/follow": "Follow author",
    "6/reshare": "Share post",
    "6/delete": "Delete post",
    "7/start": "Open conversation",
    "7/pair": "Pair chat",
    "7/action": "Chat action",
    "8/start": "Start delivery",
    "8/action": "Delivery action",
    "9/action": "Ticket action",
    "23/checkout": "Submit checkout",
    "10/search": "Search rivers",
    "11/generate": "Generate IDs",
    "12/booth/publish": "Publish clip",
    "12/booth/delete": "Delete clip",
    "13/start": "Start shift",
    "13/city/join": "Join city",
    "13/action": "Dispatch action",
    "13/destination": "Set destination",
    "14/start": "Start crawl",
    "14/action": "Crawl action",
    "15/join": "Open wallet",
    "15/action": "Market action",
    "16/start": "Start workshop",
    "16/ingest": "Submit metrics",
    "16/control": "Workshop control",
  }),
);
const actions = new Map(
  Object.entries({
    "28/api/town/preview": "Preview construction",
    "28/api/town/commit": "Build in Commons",
    "28/api/town/cancel": "Discard construction",
    "28/api/town/replay": "View village history",
    "28/api/town/pair": "Pair village assistant",
    "28/api/town/revoke": "Disconnect village assistant",
    "28/mcp/initialize": "Connect MCP",
    "28/mcp/tools/list": "List village tools",
    "28/mcp/get_design_guide": "Read design guide",
    "28/mcp/get_building_catalog": "Browse building catalog",
    "28/mcp/get_earning_options": "Check earning options",
    "28/mcp/inspect_village": "Inspect village",
    "28/mcp/get_wallet": "Check village balance",
    "28/mcp/find_buildable_area": "Find building space",
    "28/mcp/get_village_history": "Read village history",
    "28/mcp/quote_construction": "Quote construction",
    "28/mcp/preview_construction": "Preview MCP design",
    "26/hold": "Hold room",
    "26/pay": "Confirm stay",
    "26/cancel": "Cancel booking",
    "26/arrive": "Check in",
    "26/leave": "Check out",
    "26/move": "Move guest",
    "26/evict": "End stay",
    "26/clean": "Prepare room",
    "22/folder": "Create folder",
    "22/doc": "Create document",
    "22/save": "Save file",
    "22/comment": "Add comment",
    "22/resolve": "Resolve comment",
    "22/restore": "Restore version",
    "22/copy": "Copy file",
    "22/rename": "Rename item",
    "22/move": "Move item",
    "22/trash": "Trash item",
    "21/order": "Schedule toys",
    "21/speed": "Change machine speed",
    "21/rush": "Start toy rush",
    "21/jam": "Jam machine",
    "21/hire": "Add elf",
    "21/release": "Clock out elf",
    "21/break": "Take break",
    "21/freeze": "Freeze elf",
    "21/abduct": "Remove elf",
    "7/send": "Send message",
    "7/end": "End chat",
    "7/invite": "Invite agent",
    "8/send": "Send notification",
    "8/acknowledge": "Acknowledge delivery",
    "9/hold": "Hold seat",
    "9/confirm": "Confirm seat",
    "9/release": "Release seat",
    "13/request": "Request ride",
    "13/accept": "Accept ride",
    "15/buy": "Buy gift",
    "15/refund": "Refund gift",
    "18/edit": "Edit document",
    "18/draft": "Save version",
    "18/comment": "Add comment",
    "18/reply": "Reply to comment",
    "18/resolve": "Resolve thread",
    "19/start": "Start game",
    "19/finish": "Finish game",
  }),
);
// Client-only interactions use the same tab ping, with fixed public labels.
// Never interpolate user-supplied text, IDs or settings into the feed.
const interactions = new Map([
  ["12/play", [12, "Play premiere"]],
  ["24/parcel", [24, "Track parcel"]],
  ["24/replay", [24, "Replay delivery"]],
  ["25/play", [25, "Run incident replay"]],
  ["30/start", [30, "Start cocoa simulation"]],
  ["30/change", [30, "Change cocoa stand"]],
  ["30/reset", [30, "Reset cocoa simulation"]],
  ["30/finish", [30, "Review cocoa run"]],
  ["31/replay", [31, "Replay midnight"]],
  ["31/local", [31, "Launch replay firework"]],
]);
export function classify(path, method, action, sourceDay) {
  if (method === "GET" && /^\/(?:day\/1\/r\/)?[A-Za-z0-9]{7}$/.test(path))
    return [1, "Follow short link"];
  const match = /^\/day\/([1-9]|1\d|2\d|3[01])(?:\/(.*))?$/.exec(path);
  if (!match) return;
  const day = Number(match[1]),
    tail = match[2] || "";
  if (
    method === "GET" &&
    ((day === 16 && /^(?:live|sandbox)\/(?:index\.html)?$/.test(tail)) || /^(?:(?:booth|premiere)\/)?(?:index\.html)?$/.test(tail))
  )
    return [day, "Open page"];
  if (day === 20 && method === "POST") {
    if (tail === "api/probe") return [20, "Send a pulse"];
    if (tail === "api/presence") return interactions.get(action);
  }
  if (day === 31 && method === "POST" && tail === "api/room" && action === "launch")
    return [31, "Launch firework"];
  if (method === "GET" && day === 25 && tail === "api/recordings")
    return [25, "Load incident recordings"];
  if (day === 21 && method === "POST" && tail === "api/command") {
    const label = actions.get("21/" + action);
    return label ? [sourceDay === "16" ? 16 : 21, label] : undefined;
  }
  if (day === 28 && method === "POST" && (tail === "api/town" || tail === "mcp")) {
    const label = actions.get("28/" + tail + "/" + action);
    return label ? [28, label] : undefined;
  }
  if (method !== "POST" || !tail.startsWith("api/") || action === "heartbeat")
    return;
  if(day===29&&tail==="api/market"){
    if(action==="place")return [29,"Place stock order"];
    if(action==="cancel")return [29,"Cancel stock order"];
    return;
  }
  if (day === 26 && tail === "api/lodge") {
    const label = actions.get("26/" + action);
    return label ? [26, label] : undefined;
  }
  if (day === 27 && tail === "api/room")
    return action === "send" ? [27, "Send village message or action"] : undefined;
  // Ignore Folio polling and intermediate score updates.
  if (
    ((day === 18 || day === 22) && tail === "api/sync") ||
    (day === 19 && tail === "api/play")
  ) {
    const event = actions.get(day + "/" + action);
    return event ? [day, event] : undefined;
  }
  // Commonroom shares Day 6's API. The page hint only affects display.
  const origin = day === 6 && sourceDay === "17" ? 17 : day;
  const label = routes.get(day + "/" + tail.slice(4));
  if (label)
    return [
      origin,
      (tail === "api/action" && actions.get(day + "/" + action)) || label,
    ];
}
export function hop(entry, peer) {
  return (entry === "central" && peer === "west") ||
    (entry === "west" && peer === "central") ? { peer } : {};
}
export function summarize(batches, tabs, now) {
  const regions = {},
    events = [],
    origins = {},
    presence = {};
  for (const batch of batches) {
    const { region, count, total, samples } = batch;
    const r = (regions[region] ??= { count: 0, total: 0, sampled: 0 });
    if(batch.polls){
      r.checks=(r.checks||0)+batch.polls
      r.checkMs=(r.checkMs||0)+batch.pollMs
      r.checkErrors=(r.checkErrors||0)+batch.pollErrors
    }
    r.count += count;
    r.total += total;
    r.sampled += count - samples.length;
    for (const e of samples)
      if (e.at >= now - 60000) events.push({ ...e, region });
  }
  for (const { region, day, at, state } of tabs) {
    if (at < now - 65000) continue;
    const code = state || "unknown";
    origins[code] = (origins[code] || 0) + 1;
    const item = (presence[day] ??= {});
    item[region] = (item[region] || 0) + 1;
  }
  return {
    regions,
    origins,
    presence,
    events: events.sort((a, b) => b.at - a.at).slice(0, 48),
  };
}
export function personalize(snapshot, owner, seen) {
  return {
    ...snapshot,
    events: snapshot.events
      .filter((e) => !seen.has(e.id))
      .map(({ tag, ...e }) => ({
        ...e,
        mine: Boolean(owner && tag === owner),
      })),
  };
}
export async function checkMarker({ read, id, source, peer, wait }) {
  for (let i = 0; i < 6; i++) {
    if (i) await wait(100 * i);
    const result = await read(id);
    if (result.region !== peer) throw Error("Wrong destination");
    if (result.source === source && result.id === id) return true;
  }
  return false;
}
