import { simulation, unavailable } from "./simulation.js";
import { randomUUID } from "node:crypto";
export const types = [
  ["Elf Economy", 24, 15, 2],
  ["Gingerbread Double", 16, 24, 4],
  ["Fireside King", 12, 32, 2],
  ["Aurora Suite", 6, 45, 4],
  ["Reindeer Penthouse", 2, 65, 6],
  ["Santa’s Residence", 1, 90, 8],
];
export const rooms = types.flatMap(([name, count, rate, capacity], i) =>
  Array.from({ length: count }, (_, j) => ({
    name,
    number: 100 * (i + 1) + j + 1,
    rate: rate * 100,
    capacity,
  })),
);
const day = 86400000,
  turnover = 90000,
  checkoutWindow = 5 * 60000;
const reject = (message) => {
  throw Object.assign(new Error(message), { statusCode: 409 });
};
// Inventory uses calendar nights. Keep each stay in its original booking zone.
export function localDay(now, timeZone = "UTC") {
  if (typeof timeZone !== "string" || timeZone.length > 64)
    reject("Invalid time zone.");
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "numeric",
      day: "numeric",
    }).formatToParts(now);
    const {
      year,
      month,
      day: date,
    } = Object.fromEntries(parts.map((p) => [p.type, Number(p.value)]));
    return Date.UTC(year, month - 1, date) / day;
  } catch {
    reject("Invalid time zone.");
  }
}
function midnight(date, zone) {
  // Find the first instant of this local day, including offset changes at midnight.
  let lo = (date - 1) * day,
    hi = (date + 1) * day;
  while (hi - lo > 1) {
    const mid = Math.floor((hi + lo) / 2);
    if (localDay(mid, zone) < date) lo = mid;
    else hi = mid;
  }
  return hi;
}
// Never replay an automated arrival that started while a real guest owned a room.
function resume(h, room, at) {
  h.resumed ??= {};
  h.resumed[room] = Math.max(h.resumed[room] || 0, at);
}
function advance(h, now) {
  for (const [number, ranges] of Object.entries(h.released || {})) {
    h.released[number] = ranges.filter(
      ([, end]) => end > Math.floor(now / day) - 1,
    );
    if (!h.released[number].length) delete h.released[number];
  }
  h.dirty ??= {};
  h.events ??= [];
  h.revenue ??= 0;
  h.stays = (h.stays || []).filter((s) => {
    if (s.status === "Held") {
      if (s.until > now) return true;
      if (s.start <= Math.floor(s.until / day) + 1) resume(h, s.room, s.until);
      return false;
    }
    if (
      s.desk &&
      s.status === "Reserved" &&
      s.start <= localDay(now, s.timeZone)
    )
      s.status = "Occupied";
    const departure = s.departure ?? s.end * day;
    if (departure > now) return true;
    resume(h, s.room, departure);
    if (s.status === "Occupied" && departure + turnover > now)
      h.dirty[s.room] = departure + turnover;
    return false;
  });
  for (const n in h.dirty)
    if (h.dirty[n] <= now) {
      resume(h, n, h.dirty[n]);
      delete h.dirty[n];
    }
}
export function view(h, id, w, now) {
  h ??= {};
  advance(h, now);
  const { first, nights, dirty, events } = simulation(h, rooms, now);
  return {
    simulated: { first, nights, dirty },
    now,
    rooms,
    balance: w.balance,
    dirty: { ...dirty, ...h.dirty },
    revenue: h.revenue,
    events: [...h.events, ...events].sort((a, b) => b.at - a.at).slice(0, 20),
    stays: h.stays.map(({ owner, key, ...s }) =>
      s.desk
        ? s
        : owner === id
          ? { ...s, key, mine: true }
          : {
              room: s.room,
              start: s.start,
              end: s.end,
              status: s.status,
              until: s.until,
              rate: s.rate,
            },
    ),
  };
}
export function change(
  h,
  id,
  w,
  {
    action,
    destination,
    reference,
    room,
    start,
    end,
    key,
    guests,
    timeZone = "UTC",
    guestName,
    arrival,
  },
  now,
) {
  advance(h, now);

  let s = h.stays.find((x) => x.owner === id && x.key === key);
  const log = (label, n) => {
    h.events.unshift({ label, room: n, at: now });
    h.events.length = Math.min(20, h.events.length);
  };
  if (action === "move" || action === "evict") {
    const today = localDay(now, timeZone);
    const source = rooms.find((r) => r.number === room);
    if (
      !source ||
      !Number.isInteger(start) ||
      start < today ||
      start > today + 60
    )
      reject("Choose a current stay.");
    const schedule = simulation(h, rooms, now);
    const existing = h.stays.find(
      (x) => x.room === room && x.start <= start && start < x.end,
    );
    if (existing) {
      if (
        existing.desk ? existing.reference !== reference : existing !== s || !s
      )
        reject("This stay is managed by another guest.");
      s = existing;
    } else {
      // Reconstruct the exact contiguous stay shown by the desk under the inventory lock.
      const row = schedule.nights[room],
        i = start - schedule.first;
      if (!/[OR]/.test(row[i] || "")) reject("This stay has ended.");
      let a = i,
        b = i + 1;
      while (a > 0 && row[a - 1] !== "-") a--;
      while (b < row.length && row[b] !== "-") b++;
      const seed = room * 71 + schedule.first + a;
      if (reference !== seed + "-" + (schedule.first + b))
        reject("The stay changed. Select it again.");
      s = {
        desk: true,
        seed,
        reference: randomUUID(),
        room,
        guests: 1 + (seed % source.capacity),
        start: schedule.first + a,
        end: schedule.first + b,
        rate: source.rate,
        status:
          schedule.first + a <= today && row[today - schedule.first] === "O"
            ? "Occupied"
            : "Reserved",
        timeZone,
        departure: midnight(schedule.first + b, timeZone),
      };
    }
    if (s.status === "Held" || (action === "evict" && s.status !== "Occupied"))
      reject("This action is no longer available.");
    const first = Math.max(today, s.start);
    if (action === "move") {
      const target = rooms.find((r) => r.number === destination);
      if (
        !target ||
        destination === room ||
        target.capacity < s.guests ||
        (first === today &&
          (h.dirty[destination] || schedule.dirty[destination])) ||
        unavailable(schedule, destination, first, s.end) ||
        h.stays.some(
          (x) => x.room === destination && first < x.end && s.end > x.start,
        )
      )
        reject("Room unavailable for this stay. Choose another room.");
    }
    if (!existing) {
      h.released ??= {};
      (h.released[room] ??= []).push([s.start, s.end]);
    }
    if (s.status === "Occupied") h.dirty[room] = now + turnover;
    if (action === "evict") {
      if (existing) h.stays.splice(h.stays.indexOf(s), 1);
      log("Evicted", room);
    } else {
      s.rate ??= source.rate;
      if (s.desk) {
        s.arrived ??= s.start;
        s.start = first;
      }
      s.room = destination;
      if (!existing) h.stays.push(s);
      log("Moved from room " + room, destination);
    }
    return;
  }
  if (action === "clean") {
    if (!Number.isInteger(room)) reject("Invalid room.");
    if (h.dirty[room]) {
      resume(h, room, now);
      delete h.dirty[room];
    } else {
      const until = simulation(h, rooms, now).dirty[room];
      if (!until) reject("Already clean.");
      h.cleaned ??= {};
      h.cleaned[room] = until;
    }
    log("Ready for guests", room);
    return;
  }
  if (typeof key !== "string" || !/^[-a-f0-9]{36}$/.test(key))
    reject("Invalid reservation.");
  if (action === "hold") {
    const today = localDay(now, timeZone);
    const r = rooms.find((r) => r.number === room);
    if (
      !r ||
      ![start, end, guests].every(Number.isInteger) ||
      start < today ||
      start > today + 60 ||
      end <= start ||
      end - start > 7 ||
      guests < 1 ||
      guests > r.capacity
    )
      reject("Check your dates and party size.");
    if (s) return;
    if (w.ledger.some((j) => j.id === key))
      reject("This receipt has already been used.");
    const mine = h.stays.filter((x) => x.owner === id);
    if (mine.some((x) => x.status === "Held") || mine.length >= 4)
      reject("Release your hold first. Limit four stays.");
    const schedule = simulation(h, rooms, now);
    if (
      (start === today && (h.dirty[room] || schedule.dirty[room])) ||
      unavailable(schedule, room, start, end) ||
      h.stays.some((x) => x.room === room && start < x.end && end > x.start)
    )
      reject("Room unavailable for those nights.");
    h.stays.push({
      room,
      start,
      end,
      guests,
      key,
      owner: id,
      total: r.rate * (end - start),
      status: "Held",
      timeZone,
      departure: midnight(end, timeZone),
      until: now + checkoutWindow,
    });
    log("Held", room);
    return;
  }
  if (!s) reject("Checkout expired or stay closed.");
  function post(amount) {
    if (w.balance < amount)
      reject("Insufficient funds. Earn more in Chimney Drop.");
    if (amount > 0 && w.ledger.filter((j) => j.kind === "lodge").length >= 120)
      reject("Demo booking limit reached.");
    w.lodgeSpent = (w.lodgeSpent || 0) + amount;
    w.balance -= amount;
    w.revision++;
    h.revenue += amount;
    w.ledger.push({
      kind: amount > 0 ? "lodge" : "lodgeRefund",
      id: key,
      amount: Math.abs(amount),
      at: now,
      entries: [
        { account: "wallet", delta: -amount },
        { account: "lodge", delta: amount },
      ],
    });
  }
  if (action === "pay" && s.status === "Held") {
    const name = typeof guestName === "string" ? guestName.trim() : "";
    if (!name || name.length > 60 || /[<>\u0000-\u001f]/.test(name))
      reject("Enter a guest name up to 60 characters.");
    if (!["Afternoon", "Evening", "Late arrival", "Unsure"].includes(arrival))
      reject("Choose an arrival window.");
    if ((s.departure ?? s.end * day) <= now)
      reject("Choose new dates for this stay.");
    post(s.total);
    s.guestName = name;
    s.arrival = arrival;
    delete s.until;
    s.status = "Reserved";
    s.code = randomUUID().slice(0, 8).toUpperCase();
  } else if (action === "cancel" && s.status !== "Occupied") {
    if (s.start <= Math.floor(now / day) + 1) resume(h, s.room, now);
    if (s.status === "Reserved") post(-s.total);
    h.stays.splice(h.stays.indexOf(s), 1);
    s.status = s.status === "Held" ? "Released" : "Refunded";
  } else if (
    action === "arrive" &&
    s.status === "Reserved" &&
    s.start === localDay(now, s.timeZone) &&
    !h.stays.some((x) => x.room === s.room && x.status === "Occupied") &&
    !h.dirty[s.room]
  )
    s.status = "Occupied";
  else if (action === "leave" && s.status === "Occupied") {
    h.dirty[s.room] = now + turnover;
    h.stays.splice(h.stays.indexOf(s), 1);
    s.status = "Checked out";
  } else reject("That action is no longer available.");
  log(s.status, s.room);
}
