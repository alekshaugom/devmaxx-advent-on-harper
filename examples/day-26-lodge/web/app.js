import {
  assignments,
  shiftCompletions,
  steps,
  tidy,
  roomArt,
  paintProgress,
} from "./housekeeping.js?v=3";
const $ = (id) => document.getElementById(id),
  day = 86400000,
  money = (c) => (c / 100).toFixed(2) + " SB",
  tabs = [
    [
      "Guest",
      "Book a stay",
      "M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2 M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0",
    ],
    [
      "Front desk",
      "Check guests in & out",
      "M2 18h20M4 15a8 8 0 0 1 16 0zM12 7V4m-2 0h4M4 21h16",
    ],
    [
      "Housekeeping",
      "Prepare rooms",
      "M10 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2zM19 2v5m-2.5-2.5h5M19 16v6m-3-3h6",
    ],
    ["Management", "Occupancy & revenue", "M3 3v18h18M7 17v-5m6 5V5m6 12V9"],
  ],
  colors = {
    Available: "#ffda84",
    Unavailable: "#c5cdd2",
    Completed: "#a1d193",
    Unassigned: "#e4ded2",
    Held: "#fea475",
    Reserved: "#97cafa",
    Occupied: "#d1abfd",
    Cleaning: "#88e6ce",
    TooSmall: "#efafa3",
  };
let data,
  tab = 0,
  selected = null,
  busy = false,
  pending = false,
  version = 0;
const button = (label, action, key = "", cls = "") =>
  '<button class="' +
  cls +
  '" data-action="' +
  action +
  '" data-key="' +
  key +
  '">' +
  label +
  "</button>";
const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const localDay = (now, zone = timeZone) => {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(now);
  const {
    year,
    month,
    day: d,
  } = Object.fromEntries(parts.map((p) => [p.type, +p.value]));
  return Date.UTC(year, month - 1, d) / day;
};
const display = (
  n,
  options = { weekday: "short", month: "short", day: "numeric" },
) =>
  new Date(n * day).toLocaleDateString(undefined, {
    ...options,
    timeZone: "UTC",
  });
const nightsLabel = (n) => n + (n === 1 ? " night" : " nights");
let checkIn, checkOut, guestDates;
const held = () => data?.stays.find((s) => s.mine && s.status === "Held");
$("tabs").innerHTML = tabs
  .map(([role, task, path], i) =>
    button(
      '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' +
        path +
        '"/></svg><span><b>' +
        role +
        "</b>" +
        task +
        "</span>",
      "tab",
      i,
    ),
  )
  .join("");
for (let i = 1; i <= 8; i++)
  $("guests").add(new Option(i + (i === 1 ? " guest" : " guests"), i));
$("guests").value = 2;
async function request(url, body) {
  const res = await fetch(url, {
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body && JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) {
    const error = await res.json().catch(() => null);
    throw Object.assign(new Error(error?.title || "Request failed"), {
      status: res.status,
    });
  }
  return res.json();
}
const api = "/day/26/api/lodge";
async function refresh(join = false) {
  if (pending || busy) return;
  pending = true;
  const v = version;
  try {
    if (join) {
      const joinWallet = () => request("/day/15/api/join", {});
      await (navigator.locks
        ? navigator.locks.request("santa-wallet", joinWallet)
        : joinWallet());
    }
    const next = await request(api);
    if (v !== version) return;
    if (!data) {
      checkIn = localDay(next.now);
      checkOut = checkIn + 1;
      $("notice").textContent = "";
    }
    accept(next);
    if ($("notice").textContent.startsWith("Refresh failed."))
      $("notice").textContent = "";
    render();
  } catch (e) {
    if (v === version) $("notice").textContent = "Refresh failed. " + e.message;
  } finally {
    pending = false;
  }
}
function range() {
  return {
    start: checkIn,
    end: checkOut,
    guests: +$("guests").value,
  };
}
const floors = [6, 5, 4, 3, 2, 1];
const marks = {
  6: '<path fill="#cb4237" d="M4 19Q6 4 16 4q10 0 11 10l-7-3 5 8Z"/><rect fill="white" x="3" y="18" width="23" height="7" rx="3"/><circle fill="white" cx="27" cy="14" r="3"/>',
  5: '<path d="M12 13Q3 10 5 3m3 7L2 8m7 2 1-6m10 9q9-3 7-10m-3 7 6-2m-7 2-1-6"/><path fill="#c88953" d="M10 13 3 12q0 6 6 6c0 13 14 13 14 0q6 0 6-6l-7 1q-6-5-12 0Z"/><path d="M12 17v1m8-1v1"/><ellipse fill="#dc493e" cx="16" cy="23" rx="4" ry="3"/>',
  4: '<path fill="#84d7ba" d="M3 20 10 4l6 10 7-9 6 10-6 12-7-10-7 10Z"/><path d="m4 22 7-12 5 5 7-6 5 9"/><path fill="#ffce5a" d="m17 2 1 3 3 1-3 1-1 3-1-3-3-1 3-1Z"/>',
  3: '<path fill="#fc8043" d="M15 2q11 7 7 13l5-4c4 10-3 17-11 17S3 22 6 12l4 4q0-6 5-14Z"/><path fill="#ffe080" d="M16 14q-10 13 0 14t0-14Z"/>',
  2: '<path fill="#b87341" d="M10 12a7 7 0 1 1 12 0l5-1q6 2 1 7l-6 1 4 6q0 6-6 4l-4-6-4 6q-6 2-6-4l4-6-6-1q-5-5 1-7Z"/><path d="M13 7v1m6-1v1"/><path stroke="white" d="M13 10q3 3 6 0m-10 13 4 2m6 0 4-2"/><path stroke="#feeb96" d="M16 15v.1m0 3v.1"/>',
  1: '<path fill="#359668" d="M5 20Q1 3 25 4L17 9l9 11Z"/><circle fill="#ffcd50" cx="26" cy="5" r="3"/><path fill="#c44239" d="M3 25v-8l5 4 4-5 5 5 5-5 6 4v6Z"/>',
};
const badge = (f) =>
  `<span class="badge" aria-hidden="true"><svg viewBox="0 0 32 32" fill="none" stroke="#402f26" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${marks[f]}</svg></span>`;
// A compact server-supplied calendar keeps the same availability in every view.
function simulatedStatus(room, night, today) {
  const plan = data.simulated;
  const code = plan.nights[room][night - plan.first];
  return code === "O" && night === today
    ? "Occupied"
    : code === "O" || code === "R"
      ? "Reserved"
      : null;
}
function roomState(number, start, end, today) {
  if (start === today && data.dirty[number]) return "Cleaning";
  const stay = data.stays.find(
    (s) => s.room === number && start < s.end && end > s.start,
  );
  if (stay) return stay.status;
  for (let night = start; night < end; night++) {
    const status = simulatedStatus(number, night, today);
    if (status) return status;
  }
  return "Available";
}
function nightReport(night, today) {
  const report = { count: 0, occupied: 0, value: 0 };
  for (const r of data.rooms) {
    const guest = data.stays.find(
      (s) => s.room === r.number && s.start <= night && night < s.end,
    );
    const status = guest?.status ?? simulatedStatus(r.number, night, today);
    if (!status || status === "Held") continue;
    report.count++;
    if (night === today && status === "Occupied") report.occupied++;
    report.value += guest?.rate ?? r.rate;
  }
  return report;
}
function activity(night, today, report) {
  const total = data.rooms.length;
  const event = tab === 1 || tab === 3 ? data.events[0] : null;
  $("activity").hidden = false;
  $("capacity").textContent =
    night === today ? "Tonight’s capacity" : "Capacity · " + display(night);
  $("booked").textContent =
    Math.round((100 * report.count) / total) +
    "% booked · " +
    report.count +
    " of " +
    total +
    " rooms";
  $("load").max = total;
  $("load").value = report.count;
  $("latest").hidden = !event;
  if (!event) {
    $("latest").textContent = "";
    delete $("latest").dataset.stamp;
    return;
  }
  if ($("latest").dataset.stamp !== String(event.at)) {
    const previous = $("latest").dataset.stamp;
    $("latest").dataset.stamp = event.at;
    $("latest").innerHTML = "Room " + event.room + " · " + event.label;
    if (previous && !matchMedia("(prefers-reduced-motion: reduce)").matches)
      $("latest").animate(
        [
          { opacity: 0, transform: "translateY(4px)" },
          { opacity: 1, transform: "translateY(0)" },
        ],
        { duration: 420 },
      );
  }
}
const givenNames = [
  "Ivy",
  "Oscar",
  "Nora",
  "Leo",
  "June",
  "Milo",
  "Amara",
  "Jasper",
  "Sofia",
  "Eli",
  "Mae",
  "Hugo",
  "Freya",
  "Luca",
  "Clara",
  "Kai",
  "Ada",
];
const surnames = [
  "Bell",
  "Park",
  "Rivera",
  "Novak",
  "Patel",
  "Lind",
  "Chen",
  "Martin",
  "Sato",
  "Brooks",
  "Ellis",
  "Nguyen",
  "Baker",
  "Silva",
  "Murphy",
  "Das",
  "Frost",
  "Ito",
  "Wells",
];
function bookingFor(r, night, today) {
  const s = data.stays.find(
    (s) => s.room === r.number && s.start <= night && s.end > night,
  );
  if (s?.desk)
    return { ...s, ...identity(s.seed), start: s.arrived ?? s.start };
  if (s)
    return {
      ...s,
      guestName: s.mine
        ? s.guestName || "Checkout in progress"
        : "Private guest",
    };
  const status = simulatedStatus(r.number, night, today);
  if (!status) return null;
  const plan = data.simulated,
    row = plan.nights[r.number];
  let start = night - plan.first,
    end = start + 1;
  while (start > 0 && row[start - 1] !== "-") start--;
  while (end < row.length && row[end] !== "-") end++;
  const seed = r.number * 71 + plan.first + start;
  return {
    status,
    start: start + plan.first,
    end: end + plan.first,
    desk: true,
    reference: seed + "-" + (plan.first + end),
    ...identity(seed),
    guests: 1 + (seed % r.capacity),
    earlier: start === 0,
    later: end === row.length,
  };
}
function identity(seed) {
  return {
    guestName:
      givenNames[seed % givenNames.length] +
      " " +
      surnames[Math.floor(seed / givenNames.length) % surnames.length],
    arrival: ["Afternoon", "Evening", "Late arrival"][seed % 3],
  };
}
const field = (label, value) =>
  '<div class="account"><span>' + label + "</span><b>" + value + "</b></div>";
const fullDate = (n) =>
  display(n, { month: "short", day: "numeric", year: "numeric" });
function reservationInfo(r, night, today, controls) {
  const s = bookingFor(r, night, today);
  if (!s)
    return '<p class="muted">No reservation for ' + display(night) + ".</p>";
  const rate = s.total ?? (s.end - s.start) * (s.rate ?? r.rate);
  const editable = tab === 1 && (s.mine || s.desk) && s.status !== "Held";
  const actions = editable
    ? '<div class="desk-actions">' +
      button("Move room", "move", r.number, "primary") +
      (s.status === "Occupied"
        ? button("Evict guest", "evict", r.number, "danger")
        : "") +
      "</div>"
    : "";
  return (
    '<div class="folio"><strong>' +
    escapeText(s.guestName) +
    "</strong>" +
    (s.guests
      ? " · " + s.guests + (s.guests === 1 ? " guest" : " guests")
      : "") +
    (s.code ? " · " + escapeText(s.code) : "") +
    "</div>" +
    field("Arrival", (s.earlier ? "By " : "") + fullDate(s.start)) +
    field("Departure", (s.later ? "After " : "") + fullDate(s.end)) +
    (s.arrival ? field("Arrival window", escapeText(s.arrival)) : "") +
    field("Nightly rate", money(s.rate ?? r.rate)) +
    (!s.earlier && !s.later ? field("Stay total", money(rate)) : "") +
    (s.mine ? '<div class="row">' + controls(s) + "</div>" : "") +
    actions
  );
}
function deskList(from, today) {
  const rows = data.rooms
    .map((r) => ({ r, s: bookingFor(r, from, today) }))
    .filter((x) => x.s)
    .sort(
      (a, b) =>
        Number(!!b.s.mine) - Number(!!a.s.mine) ||
        a.s.end - b.s.end ||
        a.r.number - b.r.number,
    );
  return (
    '<h2>Front desk</h2><p class="muted">' +
    display(from) +
    " · Select a stay to view its details.</p>" +
    ["Occupied", "Reserved", "Held"]
      .map((status) => {
        const group = rows.filter((x) => x.s.status === status);
        if (!group.length) return "";
        return (
          "<h3>" +
          status +
          " · " +
          group.length +
          "</h3>" +
          group
            .map(({ r, s }) =>
              button(
                "<b>" +
                  r.number +
                  "</b><span>" +
                  (s.mine ? "Your stay · " : "") +
                  escapeText(s.guestName) +
                  "</span><span>Out " +
                  display(s.end, { month: "short", day: "numeric" }) +
                  "</span>",
                "select",
                r.number,
                "guest-row" + (selected === r.number ? " chosen" : ""),
              ),
            )
            .join("")
        );
      })
      .join("")
  );
}
function shiftList(tasks) {
  const group = (done) => {
    const numbers = Object.keys(tasks)
      .filter((n) => (tasks[n] === steps) === done)
      .sort((a, b) => (b === "309") - (a === "309") || a - b);
    return (
      '<section class="jobs ' +
      (done ? "done" : "todo") +
      '"><h3>' +
      (done ? "Completed" : "To clean") +
      " · " +
      numbers.length +
      "</h3>" +
      (numbers
        .map((n) =>
          button(
            (done ? "✓ " : "") +
              "Room " +
              n +
              (tasks[n] && !done ? " · " + tasks[n] + "/" + steps : ""),
            "select",
            n,
            Number(n) === selected ? "chosen" : "",
          ),
        )
        .join("") ||
        '<p class="muted">' +
          (done ? "No rooms yet" : "All caught up") +
          "</p>") +
      "</section>"
    );
  };
  return (
    '<h2>Housekeeping</h2><p class="muted">Your shift is saved in this browser. Choose a room to open the door.</p><div class="shift">' +
    group(false) +
    group(true) +
    "</div>"
  );
}
function renderDetail(
  r,
  state,
  from,
  today,
  opening,
  canBook,
  nights,
  controls,
  tasks,
) {
  const box = $("detail");
  const key = tab + "-" + selected;
  const close = button("×", "clear", "", "dismiss");
  if (!r) {
    box.innerHTML =
      '<div class="empty"><b>No room selected</b><span>' +
      [
        "Choose a window or a room type.",
        "Select a window or a reservation.",
        "Choose a room from your list or the lodge.",
        "Choose a window to see room details.",
      ][tab] +
      "</span></div>";
  } else if (tab === 2 && Object.hasOwn(tasks, r.number)) {
    if (box.dataset.room !== key || !box.querySelector("#tidy"))
      box.innerHTML =
        '<div class="line"><h2>Room ' +
        r.number +
        "</h2>" +
        close +
        "</div>" +
        roomArt(r.number);
    paintProgress(box, tasks[r.number]);
  } else {
    const header =
      '<div class="line"><small>ROOM ' +
      r.number +
      " · " +
      state(r).replace("TooSmall", "Too small") +
      "</small>" +
      close +
      "</div><h2>" +
      r.name +
      "</h2>";
    let content = "";
    if (tab === 0) {
      content =
        "Sleeps " +
        r.capacity +
        " · " +
        money(r.rate) +
        " per night" +
        (opening ||
          (canBook && !held()
            ? button(
                "Book " + nightsLabel(nights) + " · " + money(r.rate * nights),
                "hold",
                "",
                "primary",
              )
            : ""));
    } else if (tab === 2)
      content = "<p>No cleaning assigned for this room.</p>";
    else content = reservationInfo(r, from, today, controls);
    box.innerHTML = header + content;
  }
  box.dataset.room = key;
  box
    .querySelector(".dismiss")
    ?.setAttribute("aria-label", "Clear room selection");
}

function render() {
  if (!data) return;
  const focused = document.activeElement;
  const focusedSection = focused?.closest(
    "#quote,#detail,#panel,#hotel,#bookings",
  );
  const { rooms, stays, balance, revenue, events, now } = data,
    { start, end, guests } = range(),
    today = localDay(now),
    nights = end - start;
  const valid =
    start >= today && start <= today + 60 && nights >= 1 && nights <= 7;
  const from = tab === 2 || !valid ? today : start;
  const report = nightReport(from, today);
  activity(from, today, report);
  const status = (r, a = start, b = tab === 0 ? end : start + 1) =>
    roomState(r.number, a, b, today);
  const tasks = tab === 2 || tab === 3 ? assignments(data, today) : {};
  const state = (r) => {
    if (tab === 2)
      return tasks[r.number] === steps
        ? "Completed"
        : Object.hasOwn(tasks, r.number)
          ? "Cleaning"
          : "Unassigned";
    if (tab === 0)
      return guests > r.capacity
        ? "TooSmall"
        : status(r) === "Available"
          ? "Available"
          : "Unavailable";
    return status(r);
  };
  const mine = stays.filter((s) => s.mine),
    room = rooms.find((r) => r.number === selected);
  $("cash").textContent = money(balance) + " ↗";
  $("cash").setAttribute("aria-label", "Open wallet, " + money(balance));
  Array.from($("tabs").children).forEach((b, i) =>
    b.setAttribute("aria-pressed", i === tab),
  );
  $("filters").hidden = tab === 2;
  $("back-today").hidden = tab === 0 || tab === 2 || from === today;
  $("back-today").dataset.key = today;
  $("party").hidden = $("quote").hidden = $("end").hidden = tab !== 0;
  $("start").querySelector("span").textContent =
    tab === 0 ? "Arrival" : "Viewing date";
  $("start").querySelector("b").textContent = display(start);
  $("end").querySelector("b").textContent = display(end);
  const current = held();
  const canBook = valid && !!room && state(room) === "Available";
  $("earn").hidden = tab !== 0;
  if (tab === 0) {
    const cost = current?.total ?? (canBook ? room.rate * nights : 0);
    const missing = cost - balance;
    const message =
      missing > 0
        ? "You’re " +
          money(missing) +
          " short. Score " +
          missing.toLocaleString() +
          " points in Chimney Drop to cover the difference."
        : "Need more Santa Bucks? Play Chimney Drop and earn 1 SB for every 100 points.";
    if ($("earn-copy").textContent !== message)
      $("earn-copy").textContent = message;
  }
  function nextOpening(options) {
    for (let n = start + 1; n <= today + 60; n++) {
      const free = options.find(
        (r) => status(r, n, n + nights) === "Available",
      );
      if (free) return { date: n, room: free.number };
    }
  }
  const shortDate = (n) => display(n, { month: "short", day: "numeric" });
  const gap =
    tab === 0 && room && !canBook && !current && guests <= room.capacity
      ? nextOpening([room])
      : null;
  const opening = gap
    ? button(
        "Next opening · " + shortDate(gap.date),
        "opening",
        gap.date,
        "opening",
      )
    : "";
  $("quote").innerHTML = current
    ? "<span>Room " +
      current.room +
      ' · <b id="remaining"></b></span>' +
      button("Resume checkout", "resume", "", "primary")
    : !room
      ? "<span><b>" +
        rooms.filter((r) => state(r) === "Available").length +
        " rooms available</b><span>" +
        nightsLabel(nights) +
        " · Select a room below</span></span>"
      : "<span><b>" +
        room.name +
        "</b> <span>Room " +
        selected +
        " · " +
        nightsLabel(nights) +
        "</span>" +
        "</span>" +
        (canBook
          ? button(
              "Book for " + money(room.rate * nights),
              "hold",
              "",
              "primary",
            )
          : opening || "<b>Choose another room</b>");
  tick();
  // Keep the native picker open across polls on small touch screens.
  const picker = $("room-number");
  if (!picker.options.length) {
    picker.add(new Option("No room selected", ""));
    for (const floor of floors)
      for (const r of rooms.filter((r) => Math.floor(r.number / 100) === floor))
        picker.add(new Option("", r.number));
  }
  for (const option of picker.options) {
    if (!option.value) continue;
    const r = rooms.find((room) => room.number === +option.value);
    const label =
      r.number +
      " · " +
      r.name +
      " · " +
      state(r).replace("TooSmall", "Too small");
    if (option.text !== label) option.text = label;
  }
  picker.value = selected ?? "";
  const previous = new Map(
    Array.from($("hotel").querySelectorAll(".room"), (b) => [
      b.dataset.key,
      b.title,
    ]),
  );
  $("hotel").innerHTML =
    floors
      .map(
        (f, i) =>
          '<div class="floor" style="width:' +
          [21, 34, 49, 68, 82, 100][i] +
          '%">' +
          badge(f) +
          rooms
            .filter((r) => Math.floor(r.number / 100) === f)
            .map(
              (r) =>
                '<button title="' +
                r.name +
                " · " +
                state(r).replace("TooSmall", "Too small") +
                '" aria-label="Room ' +
                r.number +
                " " +
                state(r).replace("TooSmall", "Too small") +
                '" class="room ' +
                (r === room ? "selected" : "") +
                '" style="--c:' +
                colors[state(r)] +
                '" data-action="select" data-key="' +
                r.number +
                '">' +
                r.number +
                "</button>",
            )
            .join("") +
          "</div>",
      )
      .join("") + '<div class="lobby">✦ &nbsp; NORTH POLE LODGE &nbsp; ✦</div>';
  const newest = events[0];
  if (
    tab !== 0 &&
    tab !== 2 &&
    newest &&
    now - newest.at < 3500 &&
    !matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    const b = $("hotel").querySelector('[data-key="' + newest.room + '"]');
    if (b && previous.size && previous.get(b.dataset.key) !== b.title)
      b.animate(
        [
          { boxShadow: "0 0 0 4px #fff, 0 0 18px 8px #ffd882" },
          { boxShadow: "0 0 0 0 transparent" },
        ],
        { duration: 1600 },
      );
  }
  const legend =
    tab === 0
      ? ["Available", "Unavailable", "TooSmall"]
      : tab === 2
        ? ["Cleaning", "Completed", "Unassigned"]
        : ["Available", "Held", "Reserved", "Occupied", "Cleaning"];
  $("legend").innerHTML = legend
    .map((s) => [s, colors[s]])
    .map(
      ([s, c]) =>
        '<span><i style="background:' +
        c +
        '"></i>' +
        (s === "TooSmall"
          ? "Too small"
          : s === "Cleaning" && tab === 2
            ? "To clean"
            : s) +
        "</span>",
    )
    .join("");
  function controls(s) {
    const actions =
      s.status === "Held"
        ? (tab === 1
            ? button("Resume checkout", "resume", "", "primary")
            : "") + button("Cancel checkout", "cancel", s.key)
        : s.status === "Reserved"
          ? (tab === 1 && s.start === localDay(now, s.timeZone ?? "UTC")
              ? button("Check in", "arrive", s.key, "primary")
              : "") + button("Cancel & refund", "cancel", s.key)
          : tab === 1
            ? button("Check out", "leave", s.key)
            : "";
    return actions;
  }
  function stay(s) {
    const r = rooms.find((r) => r.number === s.room);
    const guest = s.guestName
      ? " · " + escapeText(s.guestName) + " · " + escapeText(s.arrival)
      : "";
    return (
      '<div class="row"><b>' +
      r.name +
      " · " +
      s.room +
      " · " +
      (s.status === "Occupied" ? "Checked in" : s.status) +
      "</b> " +
      (s.code || "") +
      "<br>" +
      display(s.start) +
      " – " +
      display(s.end) +
      " · " +
      money(s.total) +
      guest +
      "<br>" +
      controls(s) +
      "</div>"
    );
  }
  renderDetail(
    room,
    state,
    from,
    today,
    opening,
    canBook,
    nights,
    controls,
    tasks,
  );
  const guestBookings = mine
    .filter((s) => s.status !== "Held")
    .map(stay)
    .join("");
  const available = rooms.filter((r) => state(r) === "Available");
  let html = "";
  $("panel").classList.toggle("directory", tab === 0);
  $("panel").classList.toggle("has-room", !!room);
  $("panel").classList.toggle("house", tab === 2);
  if (tab === 0) {
    html =
      floors
        .map((f) => {
          const r = rooms.find((x) => x.number === 100 * f + 1);
          const list = available.filter((x) => x.name === r.name);
          const alternate =
            valid && !list.length && !current && guests <= r.capacity
              ? nextOpening(rooms.filter((x) => x.name === r.name))
              : null;
          const action =
            valid && list.length
              ? `data-action="select" data-key="${list[0].number}"`
              : alternate
                ? `data-action="select" data-key="${alternate.room}"`
                : "disabled";
          const label = !valid
            ? "Dates?"
            : guests > r.capacity
              ? "Too small"
              : list.length
                ? list.length + " available"
                : alternate
                  ? "Next · " + shortDate(alternate.date)
                  : "Full";
          return `<button class="category ${room?.name === r.name ? "chosen" : ""}" ${action}>${badge(f)}<span><b>${r.name}</b><span>${money(r.rate)} / night</span></span><em>${label}</em></button>`;
        })
        .join("") + "<p>Select a room type or choose a numbered window.</p>";
    $("bookings").innerHTML = guestBookings;
  }
  $("bookings").hidden = tab !== 0 || !guestBookings;
  if (tab !== 0) $("bookings").replaceChildren();
  if (tab === 1) html = deskList(from, today);
  if (tab === 2) html = shiftList(tasks);
  $("dashboard").hidden = tab !== 3;
  if (tab === 3) {
    dashboard(today, from, report, tasks);
    html =
      "<h2>Lodge activity</h2>" +
      field("Net lodge sales to date", money(revenue)) +
      events
        .map(
          (e) =>
            '<div class="row">' +
            new Date(e.at).toLocaleTimeString() +
            " · " +
            e.room +
            " · " +
            e.label +
            "</div>",
        )
        .join("");
  }
  if ($("list").innerHTML !== html) $("list").innerHTML = html;
  // Polling rebuilds the controls. Keep keyboard focus on the same action.
  if (focused && !focused.isConnected && focused.dataset.action) {
    const { action, key } = focused.dataset;
    const scope = focusedSection || document;
    Array.from(scope.querySelectorAll("button[data-action]"))
      .find(
        (b) =>
          b.dataset.action === action && b.dataset.key === key && b.offsetWidth,
      )
      ?.focus({ preventScroll: true });
  }
}
let previousCards;
function dashboard(today, from, report, tasks) {
  const total = data.rooms.length;
  const pct = (n) => Math.round((100 * n) / total);
  const numbers = Object.values(tasks);
  const done = shiftCompletions(),
    active = numbers.filter((n) => n > 0 && n < steps).length;
  const totalJobs = done + numbers.filter((n) => n < steps).length;
  const completion = totalJobs ? Math.round((100 * done) / totalJobs) : 0;
  const forecast = Array.from({ length: 30 }, (_, i) => {
    const date = today + i + 1;
    const { count } = nightReport(date, today);
    return { date, count, percent: pct(count) };
  });
  const roomNights = forecast.reduce((sum, x) => sum + x.count, 0);
  const avg = Math.round((roomNights * 100) / (total * forecast.length));
  const short = (n) => display(n, { month: "short", day: "numeric" });
  const cards = `
    <div class="stat gauge">
      <small>OCCUPANCY · ${from === today ? "TONIGHT" : short(from)}</small>
      <div class="arc"><svg viewBox="0 0 200 110" aria-hidden="true">
        <path d="M12 100 A88 88 0 0 1 188 100" stroke="#41655c"/>
        <path d="M12 100 A88 88 0 0 1 188 100" stroke="#ffda84" pathLength="100" stroke-dasharray="${pct(report.count)} 100" opacity="${report.count ? 1 : 0}"/>
      </svg><strong>${pct(report.count)}%</strong></div>
      <span>${report.count} of ${total} rooms booked</span>
    </div>
    <div class="stat income">
      <small>${from === today ? "TONIGHT’S EARNINGS" : "ROOM REVENUE · " + short(from)}</small>
      <strong>${money(report.value).replace(" SB", "")} <em>SB</em></strong>
      <span>Booked room value</span>
      <div class="breakdown"><span>${report.occupied} checked in</span><span>${report.count - report.occupied} reserved</span></div>
    </div>
    <div class="stat cleaning">
      <small>HOUSEKEEPING · TODAY</small>
      <strong>${completion}% <em>complete</em></strong>
      <progress max="100" value="${completion}" aria-label="Housekeeping completion"></progress>
      <span>${done} of ${totalJobs} rooms cleaned on your shift</span>
      <div class="breakdown"><span>${active} in progress</span><span>${totalJobs - done - active} waiting</span></div>
      <span id="turnover"></span>
    </div>
    <div class="stat outlook">
      <div class="line"><h2>Next 30 nights</h2><span>${roomNights} room nights booked · ${avg}% average occupancy</span></div>
      <div class="axis"><span>100%</span><span>50%</span><span>0%</span></div>
      <div class="bars">${forecast
        .map(({ date, count, percent }, i) => {
          const label =
            display(date) + " · " + count + " rooms · " + percent + "% booked";
          return `<button type="button" data-action="forecast" data-key="${date}" aria-pressed="${date === from}" aria-label="${label}" style="--fill:${percent}%"><i></i><span>${i % 7 === 0 ? short(date) : ""}</span></button>`;
        })
        .join("")}</div>
      <div id="forecast-note">${from === today ? "Select a night to see its rooms and earnings." : display(from) + " · " + report.count + " rooms · " + pct(report.count) + "% booked"}</div>
    </div>`;
  const box = $("dashboard");
  if (previousCards !== cards) {
    box.innerHTML = cards;
    previousCards = cards;
  }
  const queue = Object.entries(data.dirty).sort((a, b) => a[1] - b[1]);
  $("turnover").textContent = queue.length
    ? "Next room ready · " +
      queue[0][0] +
      " in " +
      Math.max(1, Math.ceil((queue[0][1] - data.now) / 1000)) +
      "s"
    : "All checked-out rooms are ready";
}
function readForecast(e) {
  const bar = e.target.closest('[data-action="forecast"]');
  if (bar) $("forecast-note").textContent = bar.getAttribute("aria-label");
}
$("dashboard").addEventListener("pointerover", readForecast);
$("dashboard").addEventListener("focusin", readForecast);

function escapeText(value) {
  const span = document.createElement("span");
  span.textContent = value;
  return span.innerHTML;
}
function showRoom(number) {
  selected = number;
  render();
  if (selected && matchMedia("(max-width:850px)").matches)
    $("detail").scrollIntoView({ block: "center" });
  else if (selected) $("detail").scrollIntoView({ block: "nearest" });
}
let first, last, month, choosingEnd, pickedRange;
const monthOf = (n) => {
  const d = new Date(n * day);
  return d.getUTCFullYear() * 12 + d.getUTCMonth();
};
const monthStart = (m) => Date.UTC(Math.floor(m / 12), m % 12, 1) / day;
const narrow = matchMedia("(max-width: 680px)");
function calendar() {
  const today = localDay(data.now),
    count = narrow.matches ? 1 : 2;
  const limit = choosingEnd ? first + 7 : today + 60;
  const maxMonth = Math.max(monthOf(today), monthOf(limit) - count + 1);
  month = Math.min(Math.max(month, monthOf(today)), maxMonth);
  $("when").textContent = tab
    ? "Choose a date"
    : pickedRange
      ? "Your stay"
      : choosingEnd
        ? "Choose departure"
        : "Choose arrival";
  $("prev").disabled = month <= monthOf(today);
  $("next").disabled = month >= maxMonth;
  $("months").innerHTML = Array.from({ length: count }, (_, i) => {
    const m = month + i,
      n = monthStart(m),
      days = monthStart(m + 1) - n;
    return (
      '<div class="month"><h3>' +
      display(n, { month: "long", year: "numeric" }) +
      '</h3><div class="grid">' +
      ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"]
        .map((t) => "<span>" + t + "</span>")
        .join("") +
      "<i></i>".repeat(new Date(n * day).getUTCDay()) +
      Array.from({ length: days }, (_, j) => {
        const d = n + j,
          disabled =
            d < today ||
            (choosingEnd ? d > first + 7 : d > today + 60 && d !== last);
        const picked = d === first || (!tab && last === d);
        return (
          '<button data-date="' +
          d +
          '" aria-label="' +
          display(d, { month: "long", day: "numeric", year: "numeric" }) +
          '" aria-pressed="' +
          picked +
          '" class="' +
          (picked ? "picked" : !tab && d > first && d < last ? "between" : "") +
          '" ' +
          (disabled ? "disabled" : "") +
          ">" +
          (j + 1) +
          "</button>"
        );
      }).join("") +
      "</div></div>"
    );
  }).join("");
  $("period").textContent = tab
    ? display(first)
    : display(first) +
      (last
        ? " – " + display(last) + " · " + nightsLabel(last - first)
        : " · Choose 1–7 nights");
  $("apply").textContent = tab ? "Apply date" : "Apply dates";
  $("apply").disabled = !tab && !last;
  $("today").textContent = tab ? "Today" : "Tonight";
  $("zone").textContent = "Local time · " + timeZone.replaceAll("_", " ");
}
function openCalendar(end) {
  if (!data || busy) return;
  first = checkIn;
  last = checkOut;
  choosingEnd = end;
  pickedRange = false;
  month = monthOf(end ? last : first);
  calendar();
  $("calendar").showModal();
}
$("start").onclick = () => openCalendar(false);
$("end").onclick = () => openCalendar(true);
$("prev").onclick = () => {
  month--;
  calendar();
};
$("next").onclick = () => {
  month++;
  calendar();
};
narrow.onchange = () => {
  if ($("calendar").open) calendar();
};
$("months").onclick = (e) => {
  const n = Number(e.target.dataset.date);
  if (!Number.isInteger(n)) return;
  if (tab) {
    first = n;
    last = n + 1;
  } else if (choosingEnd && n > first && n <= first + 7) {
    last = n;
    choosingEnd = false;
    pickedRange = true;
  } else {
    if (n > localDay(data.now) + 60) return;
    pickedRange = false;
    first = n;
    last = null;
    choosingEnd = true;
  }
  calendar();
  $("months")
    .querySelector('[data-date="' + n + '"]')
    ?.focus({ preventScroll: true });
};
function apply() {
  checkIn = first;
  checkOut = last;
  $("calendar").close();

  render();
}
$("apply").onclick = apply;
$("today").onclick = () => {
  first = localDay(data.now);
  last = first + 1;
  apply();
};
$("guests").onchange = () => {
  if (data) {
    render();
  }
};
$("room-number").onchange = (e) => {
  showRoom(+e.target.value || null);
};
for (const close of document.querySelectorAll("dialog .close"))
  close.onclick = () => close.closest("dialog").close();

let received = 0,
  activeKey,
  deadline;
function accept(next) {
  const previous = held();
  const initial = !data;
  data = next;
  received = performance.now();
  if (checkIn < localDay(data.now)) {
    checkIn = localDay(data.now);
    checkOut = checkIn + 1;
  }
  if (initial && held()) {
    selected = held().room;
    checkIn = held().start;
    checkOut = held().end;
    $("guests").value = held().guests;
  }
  if (previous && previous.key !== held()?.key) {
    const paid = data.stays.find((s) => s.key === previous.key);
    if (paid) outcome("Booking confirmed", confirmation(paid));
    else if (previous.until <= data.now)
      outcome(
        "Checkout expired",
        "Your room was released. No Santa Bucks were charged. Choose a room to try again.",
      );
    else $("checkout").close();
    activeKey = null;
  }
  if (held()) {
    deadline = received + held().until - data.now;
    tick();
  }
}
function tick() {
  if (!held()) return;
  const seconds = Math.max(0, Math.ceil((deadline - performance.now()) / 1000));
  $("timer").textContent =
    Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
  if ($("remaining")) $("remaining").textContent = $("timer").textContent;
  $("timer").parentElement.classList.toggle("urgent", seconds <= 60);
  $("pay").disabled = busy || seconds === 0 || data.balance < held().total;
  $("shortfall").hidden = data.balance >= held().total;
  if (!$("shortfall").hidden) {
    const message = "You’re " + money(held().total - data.balance) + " short.";
    if ($("missing-funds").textContent !== message)
      $("missing-funds").textContent = message;
  }
  $("funds").textContent = money(data.balance);
  if (
    !seconds &&
    !busy &&
    !$("pay-error").textContent.startsWith("Time’s up")
  ) {
    $("pay-error").textContent = "Time’s up. Checking your reservation…";
    refresh();
  }
}
function confirmation(s) {
  return (
    "Room " +
    s.room +
    " is booked for " +
    s.guestName +
    ". " +
    display(s.start) +
    " – " +
    display(s.end) +
    ". " +
    money(s.total) +
    " paid. Confirmation " +
    s.code +
    "."
  );
}
function outcome(title, text) {
  $("notice").textContent = title + ".";
  if (!$("checkout").open) return;
  $("reservation").hidden = true;
  $("outcome").hidden = false;
  $("outcome-title").textContent = title;
  $("receipt").textContent = text;
  $("checkout").setAttribute("aria-labelledby", "outcome-title");
  $("outcome").querySelector("button").focus();
}
function checkout() {
  const s = held();
  if (!s) return;
  if (activeKey !== s.key) {
    $("reservation").reset();
    activeKey = s.key;
  }
  const r = data.rooms.find((r) => r.number === s.room);
  $("checkout").setAttribute("aria-labelledby", "review");
  $("reservation").hidden = false;
  $("outcome").hidden = true;
  $("summary").innerHTML =
    '<div class="line"><b>' +
    r.name +
    " · " +
    r.number +
    "</b><b>" +
    money(s.total) +
    "</b></div>" +
    display(s.start) +
    " – " +
    display(s.end) +
    " · " +
    nightsLabel(s.end - s.start) +
    " · " +
    s.guests +
    (s.guests === 1 ? " guest" : " guests");
  $("pay").textContent = "Confirm & pay " + money(s.total);
  $("pay-error").textContent = "";
  tick();
  $("checkout").showModal();
}
let deskRequest;
function openDesk(action, room) {
  const today = localDay(data.now),
    r = data.rooms.find((r) => r.number === room);
  const s = bookingFor(r, checkIn, today);
  if (!s || (!s.mine && !s.desk)) return;
  const move = action === "move",
    first = Math.max(today, s.start);
  deskRequest = {
    action,
    room,
    key: s.key,
    reference: s.reference,
    start: checkIn,
    timeZone,
  };
  const choices = move
    ? data.rooms
        .filter(
          (x) =>
            x.number !== room &&
            x.capacity >= s.guests &&
            roomState(x.number, first, s.end, today) === "Available",
        )
        .sort((a, b) => Math.abs(a.rate - r.rate) - Math.abs(b.rate - r.rate))
    : [];
  $("desk-heading").textContent = move
    ? "Move to another room"
    : "Evict guest?";
  $("desk-name").textContent = s.guestName + " · Room " + room;
  $("desk-copy").textContent = move
    ? choices.length
      ? "Available for " +
        s.guests +
        (s.guests === 1 ? " guest" : " guests") +
        " through checkout on " +
        fullDate(s.end) +
        ". The nightly rate stays at " +
        money(s.rate ?? r.rate) +
        "."
      : "No other room fits this party for the full remaining stay."
    : "This ends the stay immediately without a refund. Room " +
      room +
      " will go to housekeeping. This cannot be undone.";
  $("destination-label").hidden = !move || !choices.length;
  $("destination").disabled = !move || !choices.length;
  $("destination").replaceChildren(
    ...choices.map(
      (x) =>
        new Option(
          x.number + " · " + x.name + " · Sleeps " + x.capacity,
          x.number,
        ),
    ),
  );
  $("desk-confirm").className = move ? "primary" : "danger solid";
  $("desk-confirm").textContent = move ? "Confirm move" : "Evict guest";
  $("desk-confirm").disabled = move && !choices.length;
  $("desk-error").textContent = "";
  $("desk-dialog").showModal();
}
$("desk-back").onclick = () => $("desk-dialog").close();
$("desk-dialog").oncancel = (e) => {
  if (busy) e.preventDefault();
};
$("desk-form").onsubmit = async (e) => {
  e.preventDefault();
  if (busy || $("desk-confirm").disabled) return;
  busy = true;
  version++;
  const destination =
    deskRequest.action === "move" ? +$("destination").value : undefined;
  const buttons = $("desk-form").querySelectorAll("button");
  buttons.forEach((b) => (b.disabled = true));
  try {
    accept(await request(api, { ...deskRequest, destination }));
    selected = destination || deskRequest.room;
    $("notice").textContent = destination
      ? "Guest moved from room " + deskRequest.room + " to " + destination + "."
      : "Stay ended. Room " + selected + " sent to housekeeping.";
    $("desk-dialog").close();
    render();
  } catch (error) {
    $("desk-error").textContent = error.message;
  } finally {
    busy = false;
    buttons.forEach((b) => (b.disabled = false));
  }
};

async function submit(action, key) {
  if (busy || !data) return;
  busy = true;
  version++;
  $("notice").textContent = "";
  $("pay-error").textContent = "";
  $("release").disabled = true;
  $("reservation").querySelector(".close").disabled = true;
  tick();
  const isCheckout = key && key === held()?.key;
  try {
    const next = await request(api, {
      action,
      key: key || crypto.randomUUID(),
      room: selected,
      ...range(),
      timeZone,
      ...(action === "pay"
        ? { guestName: $("name").value.trim(), arrival: $("arrival").value }
        : {}),
    });
    accept(next);
    if (action === "hold") checkout();
    if (action === "pay") {
      guestDates = null;
      checkIn = next.stays.find((s) => s.key === key).start;
      checkOut = next.stays.find((s) => s.key === key).end;
    }
    if (action === "leave") tab = 2;
    if (action === "cancel")
      $("notice").textContent = isCheckout
        ? "Checkout cancelled. No charge was made."
        : "Reservation cancelled and refunded.";
  } catch (error) {
    ($("checkout").open ? $("pay-error") : $("notice")).textContent =
      error.message;
  } finally {
    busy = false;
    $("release").disabled = false;
    $("reservation").querySelector(".close").disabled = false;
    tick();
    render();
  }
}
$("reservation").onsubmit = (e) => {
  e.preventDefault();
  if (held() && activeKey === held().key && !$("pay").disabled)
    submit("pay", activeKey);
};
$("release").onclick = () => submit("cancel", activeKey);
$("checkout").oncancel = (e) => {
  if (busy) e.preventDefault();
};
document.addEventListener("click", (e) => {
  if (e.target.closest("#tidy")) {
    if (tab === 2 && selected) {
      const count = tidy(selected);
      if (count && count < steps) {
        paintProgress($("detail"), count);
        const job = $("list").querySelector(
          '.todo [data-key="' + selected + '"]',
        );
        if (job)
          job.textContent = "Room " + selected + " · " + count + "/" + steps;
      } else render();
    }
    return;
  }
  const { action, key } = e.target.closest("button")?.dataset || {};
  if (!action || busy || !data) return;
  if (action === "tab") {
    if (tab !== +key) {
      selected = null;
      if (tab === 0) {
        guestDates = [checkIn, checkOut];
        checkIn = localDay(data.now);
        checkOut = checkIn + 1;
      } else if (
        +key === 0 &&
        guestDates &&
        guestDates[0] >= localDay(data.now)
      ) {
        [checkIn, checkOut] = guestDates;
      }
      $("list").scrollTop = 0;
    }
    tab = +key;
    $("notice").textContent = "";
    render();
    return;
  }
  if (action === "opening") {
    const nights = checkOut - checkIn;
    checkIn = Number(key);
    checkOut = checkIn + nights;
    render();
    $("notice").textContent = "";
    $("quote").scrollIntoView({ block: "nearest" });
    return;
  }
  if (action === "select" || action === "clear") {
    showRoom(action === "select" ? +key : null);
    return;
  }
  if (action === "move" || action === "evict") return openDesk(action, +key);
  if (action === "forecast") {
    $("notice").textContent = "";
    checkIn = +key;
    checkOut = checkIn + 1;
    selected = null;
    render();
    return;
  }
  if (action === "resume") return checkout();
  if (action === "leave" && !confirm("Check out now without a refund?")) return;
  if (
    action === "cancel" &&
    key !== held()?.key &&
    !confirm("Cancel your reservation and refund your Santa Bucks?")
  )
    return;
  submit(action, key);
});
window.onfocus = () => refresh(true);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) refresh();
});
setInterval(() => {
  if (!document.hidden) refresh(!data);
}, 2000);
setInterval(tick, 250);
refresh(true);

// The snow layer lives outside the room controls so polling never resets it.
const canvas = $("snow"),
  ctx = canvas.getContext("2d"),
  motion = matchMedia("(prefers-reduced-motion: reduce)");
const flakes = Array.from({ length: 185 }, () => ({
  x: Math.random(),
  y: Math.random(),
  z: Math.random(),
  phase: Math.random() * 6.28,
}));
let frame,
  visible = false,
  previous;
function snowfall(t) {
  const { width, height } = canvas.getBoundingClientRect(),
    ratio = Math.min(devicePixelRatio, 2);
  if (
    canvas.width !== Math.round(width * ratio) ||
    canvas.height !== Math.round(height * ratio)
  ) {
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  }
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, width, height);
  const dt = Math.min(0.05, (t - (previous || t)) / 1000);
  previous = t;
  for (const f of flakes) {
    f.y = (f.y + (dt * (14 + f.z * 40)) / height) % 1;
    f.x = (f.x + (dt * (5 + f.z * 4)) / width) % 1;
    ctx.fillStyle = "rgba(255,255,255," + (0.34 + f.z * 0.61) + ")";
    ctx.beginPath();
    ctx.arc(
      f.x * width + Math.sin(t / 1600 + f.phase) * 7,
      f.y * height,
      0.55 + f.z * 1.45,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
  if (visible && !motion.matches) frame = requestAnimationFrame(snowfall);
}
function animate() {
  cancelAnimationFrame(frame);
  snowfall(performance.now());
}
motion.onchange = animate;
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting;
  animate();
}).observe(canvas);
