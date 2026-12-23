import { createHash, randomBytes } from "node:crypto";
const day = 86400000;
const token = () => randomBytes(18).toString("hex");
const digest = (s) => createHash("sha256").update(s).digest("hex");
function check(ok, reason) {
  if (!ok) throw new RangeError(reason);
}
export const catalog = {};
for (const [group, rows] of Object.entries({
  Homes: [
    ["Cabin", 20, 2],
    ["Chalet", 30, 2],
    ["Cottage", 24, 2],
    ["Lodge", 45, 3],
    ["Gingerbread", 32, 2],
    ["Townhouse", 26, 2],
  ],
  Shops: [
    ["Bakery", 35, 2],
    ["Books", 30, 2],
    ["Cafe", 28, 2],
    ["Toys", 30, 2],
    ["Market", 15],
    ["Cocoa", 12],
    ["Florist", 18],
    ["Post", 32, 2],
  ],
  Landmarks: [
    ["Factory", 60, 3],
    ["Clock", 48, 2],
    ["Chapel", 44, 2],
    ["Rink", 75, 3],
    ["Pond", 25, 2],
    ["Plaza", 30, 2],
    ["School", 40, 2],
    ["Station", 45, 3],
  ],
  Forest: [
    ["Pine", 2],
    ["Fir", 3],
    ["Spruce", 4],
    ["Holly", 3],
    ["Sapling", 1],
    ["Frostpine", 5],
    ["Hedge", 2],
  ],
  Streets: [
    ["Path", 1],
    ["Brick", 2],
    ["Ice", 2],
    ["Lamp", 5],
    ["Bench", 4],
    ["Fence", 3],
    ["Sign", 3],
  ],
  Festive: [
    ["Snowman", 4],
    ["Parcel", 3],
    ["Candy", 3],
    ["Star", 6],
    ["Lantern", 4],
    ["Yule", 10],
  ],
}))
  for (const [kind, price, size = 1] of rows)
    catalog[kind] = { group, price, size };
export const guide = {
  grid: "20 × 20. x,y are integers 0–19 at the minimum corner. +x down-right, +y down-left. Footprints are squares. No overlaps. The great tree occupies a separate island.",
  style:
    "Snowy alpine village. Use catalog names exactly. Cluster shops beside paths, frame homes with pines, keep sightlines to the square. Roof colors: cranberry, teal, amber, blue. Fixed silhouettes up to three stories.",
  rules:
    "80 tile edits per rolling 24 hours per wallet including manual edits. Moving counts both footprints. New or moved objects protected from others for 12h. Move own 3, others 15. Remove own 1, others twice price. One preview per wallet. Only the player approves in browser.",
  earn: "Play Chimney Drop at /day/19/ in the same browser. Each 100 points earns 1 Santa Buck (SB). Finish a round and return to the village. All prices and balances are in SB.",
};
export const colors = ["cranberry", "teal", "amber", "blue"];
export function fresh() {
  const items = [];
  function put(kind, x, y, color = colors[items.length % 4]) {
    items.push({
      kind,
      x,
      y,
      color,
      id: items.length + 1,
      by: "Commons",
      until: 0,
    });
  }
  for (let i = 1; i < 19; i++) {
    put("Path", 9, i);
    if (i !== 9) put("Path", i, 9);
  }
  for (const row of [
    ["Clock", 7, 6],
    ["Yule", 8, 8],
    ["Bakery", 10, 7],
    ["Market", 12, 8],
    ["Cocoa", 13, 8],
    ["Cabin", 4, 7],
    ["Chalet", 7, 10],
    ["Pond", 13, 11],
    ["Gingerbread", 10, 12],
    ["Post", 5, 11],
    ["Lamp", 6, 8],
    ["Lamp", 10, 10],
    ["Lamp", 8, 13],
    ["Snowman", 11, 10],
    ["Bench", 12, 11],
    ["Parcel", 7, 8],
    ["Fir", 15, 12],
    ["Pine", 15, 11],
    ["Pine", 13, 13],
    ["Yule", 8, 14],
  ])
    put(...row);
  for (const [x, y] of [
    [2, 5],
    [3, 6],
    [2, 7],
    [4, 5],
    [6, 6],
    [3, 11],
    [4, 12],
    [5, 14],
    [6, 14],
    [7, 15],
    [11, 15],
    [12, 14],
    [14, 15],
    [16, 10],
    [15, 7],
    [14, 6],
    [13, 5],
    [10, 5],
    [7, 4],
    [6, 3],
    [11, 3],
    [3, 14],
    [16, 13],
    [8, 17],
    [12, 16],
  ])
    put(["Pine", "Frostpine", "Spruce"][items.length % 3], x, y);
  return {
    items,
    next: items.length + 1,
    version: 0,
    players: {},
    history: [],
    damage: [],
  };
}
function cells({ x, y, kind }) {
  const size = catalog[kind].size;
  check(
    [x, y].every((n) => Number.isInteger(n) && n >= 0 && n + size <= 20),
    "Outside the island.",
  );
  return Array.from(
    { length: size * size },
    (_, i) => x + (i % size) + 20 * (y + Math.floor(i / size)),
  );
}
const used = (list, now) =>
  list.filter((e) => now - e.at < day).reduce((s, e) => s + e.n, 0);
export function quote(w, p, ops, now) {
  check(
    Array.isArray(ops) && ops.length > 0 && ops.length <= 80,
    "Choose 1–80 changes.",
  );
  const items = [...w.items],
    changes = [],
    removed = [];
  let cost = 0,
    tiles = 0,
    damage = 0,
    next = w.next;
  const occupied = new Set(items.flatMap(cells));
  for (const op of ops) {
    const { action, kind, x, y, id, color = "cranberry" } = op || {};
    check(["build", "move", "remove"].includes(action), "Unknown action.");
    let item,
      price = 0;
    if (action === "build") {
      check(
        typeof kind === "string" &&
          Object.hasOwn(catalog, kind) &&
          colors.includes(color),
        "Choose a catalog item and roof color.",
      );
      item = { kind, x, y, color, id: next++, by: p.name };
      price = catalog[kind].price;
    } else {
      const old = w.items.find((o) => o.id === id);
      check(old && items.includes(old), "Choose an existing object only once.");
      const own = old.by === p.name;
      check(
        own || old.until <= now,
        "Protected for 12 hours after construction or relocation.",
      );
      const area = cells(old);
      tiles += area.length;
      if (!own) damage += area.length;
      area.forEach((c) => occupied.delete(c));
      removed.push(old);
      items.splice(items.indexOf(old), 1);
      if (action === "move") {
        check(x !== old.x || y !== old.y, "Choose a new location.");
        item = { ...old, x, y };
        price = own ? 3 : 15;
      } else price = own ? 1 : catalog[old.kind].price * 2;
    }
    if (item) {
      const area = cells(item);
      check(
        area.every((i) => !occupied.has(i)),
        "Occupied tiles. Choose open snow.",
      );
      area.forEach((i) => occupied.add(i));
      tiles += area.length;
      item.until = now + day / 2;
      items.push(item);
    }
    cost += price;
    changes.push({
      action,
      item,
      price,
      id: action === "build" ? item.id : id,
    });
  }
  check(tiles + used(p.edits, now) <= 80, "Rolling 80-tile limit exceeded.");
  check(
    damage + used(w.damage, now) <= 80,
    "Village relocation and removal limit reached.",
  );
  return {
    changes,
    removed,
    cost,
    tiles,
    damage,
    next,
    shortfall: Math.max(0, Math.round(cost * 100 - p.balance * 100) / 100),
  };
}
function status(p, now) {
  return {
    name: p.name,
    balance: p.balance,
    remaining: 80 - used(p.edits, now),
  };
}
export function agentAccount(w, code, now) {
  check(
    typeof code === "string" && /^[a-f0-9]{36}$/.test(code),
    "Use the private pairing prompt from Design with AI.",
  );
  const hash = digest(code);
  const p = Object.values(w.players).find(
    (v) => v.pair === hash && v.expires > now,
  );
  check(p, "Pair again in the village.");
  return p.account;
}
export function operate(w, q, now = Date.now(), agent = false, cents) {
  const { action, key, code } = q;
  const date = Math.floor(now / day);
  let p;
  if (agent) {
    check(
      ["inspect", "wallet", "find", "history", "quote", "preview"].includes(
        action,
      ),
      "Browser action only.",
    );
    p = w.players[digest(agentAccount(w, code, now))];
  } else {
    check(
      typeof key === "string" && /^[a-f0-9]{64}$/.test(key),
      "Invalid wallet.",
    );
    const hash = digest(key);
    p = w.players[hash];
    if (!p) {
      check(action === "state", "Open your village first.");
      for (const [k, v] of Object.entries(w.players))
        if (now - v.last > 30 * day) delete w.players[k];
      check(Object.keys(w.players).length < 500, "Village is full.");
      p = w.players[hash] = {
        name:
          ["Frost", "Cocoa", "Pine", "Snow"][parseInt(hash[0], 16) % 4] +
          "-" +
          hash.slice(0, 10),
        account: key,
        balance: 0,
        date,
        last: now,
        edits: [],
        ledger: [],
      };
    }
    if (p.date !== date) {
      p.date = date;
      p.last = now;
    }
  }
  check(
    Number.isSafeInteger(cents) && cents >= 0,
    "Open the shared Santa Bucks wallet.",
  );
  p.balance = cents / 100;
  const wallet = status(p, now);
  const history = w.history.map(({ changes, removed, ...h }) => h);
  if (action === "state") {
    const plan =
      p.plan?.expires > now && (!p.plan.agent || p.expires > now)
        ? p.plan
        : null;
    return {
      wallet,
      ledger: p.ledger,
      version: w.version,
      items: q.version === w.version ? undefined : w.items,
      history,
      plan,
      pairedUntil: p.expires || 0,
      catalog: q.version === undefined ? catalog : undefined,
    };
  }
  if (action === "history") return history;
  if (action === "inspect")
    return { items: w.items, version: w.version, wallet };
  if (action === "wallet") return wallet;
  if (action === "quote" || action === "preview") {
    const result = quote(w, p, q.ops, now);
    const summary = {
      ...result,
      wallet,
      version: w.version,
      earn: result.shortfall ? guide.earn : undefined,
    };
    if (action === "preview") {
      check(
        !p.plan || p.plan.expires <= now || p.plan.version !== w.version,
        "Review or discard the existing preview first.",
      );
      if (agent) {
        p.proposals = (p.proposals || []).filter((at) => now - at < 3600000);
        check(
          p.proposals.length < 20,
          "Hourly AI preview limit reached. You can still build manually.",
        );
        p.proposals.push(now);
      }
      p.plan = {
        ...summary,
        imported: !agent && q.imported === true,
        id: token(),
        expires: Math.min(now + 900000, agent ? p.expires : Infinity),
        agent,
      };
    }
    return summary;
  }
  if (action === "find") {
    check(
      typeof q.kind === "string" && Object.hasOwn(catalog, q.kind),
      "Choose a catalog item.",
    );
    const open = [],
      occupied = new Set(w.items.flatMap(cells));
    for (let y = 0; y <= 20 - catalog[q.kind].size; y++)
      for (let x = 0; x <= 20 - catalog[q.kind].size; x++)
        if (cells({ x, y, kind: q.kind }).every((i) => !occupied.has(i)))
          open.push([x, y]);
    return open;
  }
  check(!agent, "Browser action only.");
  if (action === "pair") {
    if (p.plan?.agent) delete p.plan;
    const value = token();
    p.pair = digest(value);
    p.expires = now + 3600000;
    return { code: value };
  }
  if (action === "revoke") {
    delete p.pair;
    p.expires = 0;
    if (p.plan?.agent) delete p.plan;
    return {};
  }
  if (action === "replay") return w.history;
  if (action === "cancel") {
    check(p.plan?.id === q.id, "Preview changed.");
    delete p.plan;
    return {};
  }
  if (action === "commit") {
    if (p.receipt && q.id === p.receipt.id) return p.receipt;
    const plan = p.plan;
    check(
      plan &&
        plan.id === q.id &&
        plan.expires > now &&
        (!plan.agent || p.expires > now),
      "Preview expired.",
    );
    check(
      plan.version === w.version,
      "Village changed. Discard and plan again.",
    );
    const ops = plan.changes.map(({ action, item, id }) => ({
      ...item,
      action,
      id,
    }));
    const result = quote(w, p, ops, now);
    check(
      result.cost === plan.cost && !result.shortfall,
      "Play Chimney Drop or revise your plan.",
    );
    const { changes, removed, cost, tiles, damage, next } = result;
    w.items = w.items
      .filter((o) => !removed.includes(o))
      .concat(changes.flatMap((c) => (c.item ? [c.item] : [])));
    w.next = next;
    w.version++;
    w.history.unshift({
      changes,
      removed,
      version: w.version,
      at: now,
      name: p.name,
      agent: plan.agent,
      cost,
      tiles,
      label:
        changes.length === 1
          ? changes[0].action + " · " + (changes[0].item || removed[0]).kind
          : changes.length + " changes",
    });
    w.history.splice(60);
    p.balance = (cents - cost * 100) / 100;
    p.ledger.unshift({ at: now, value: -cost, label: "Plan #" + w.version });
    p.ledger.splice(24);
    p.edits = p.edits
      .filter((e) => now - e.at < day)
      .concat({ at: now, n: tiles });
    w.damage = w.damage.filter((e) => now - e.at < day);
    if (damage) w.damage.push({ at: now, n: damage });
    delete p.plan;
    return (p.receipt = { id: q.id, version: w.version, cost });
  }
  throw new RangeError("Unknown command.");
}
