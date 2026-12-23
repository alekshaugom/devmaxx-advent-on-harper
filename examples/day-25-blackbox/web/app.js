import {
  cases,
  readRecordings,
  simulate,
  routePayment,
  lanesAfterChange,
  acceptSale,
} from "./cases.js?v=lab13";
import { draw } from "./map.js?v=lab13";
const $ = (id) => document.getElementById(id);
const defaults = [
  { fault: "partial", mode: "standby", signal: "pulse", isolateAt: 35 },
  { rate: 10, floor: 0, limit: 10 },
  { policy: "local" },
];
const options = [
  [
    [
      "fault",
      "Failure",
      { partial: "Switch drops some payments", offline: "Switch goes offline" },
    ],
    [
      "mode",
      "Routing",
      {
        single: "Primary only",
        standby: "Standby backup",
        both: "Active-active",
      },
    ],
    [
      "signal",
      "Health check",
      { pulse: "Heartbeat", purchases: "Payment success" },
    ],
  ],
  [
    ["rate", "Orders / sec", { 6: "6", 10: "10", 14: "14", 18: "18" }],
    [
      "floor",
      "Min. online",
      { 0: "No minimum", 2: "2 lanes", 5: "5 lanes", 8: "8 lanes" },
    ],
    ["limit", "Removal limit", { 1: "1 lane", 4: "4 lanes", 10: "No limit" }],
  ],
  [
    [
      "policy",
      "During a split",
      {
        local: "Local decisions",
        quorum: "Require both",
        owner: "West owns stock",
      },
    ],
  ],
];
const titles = ["Payment failover", "Workshop overload", "Split inventory"];
const logos = [
  '<svg aria-hidden="true" viewBox="0 0 576 512"><path fill="currentColor" transform="translate(0 448) scale(1 -1)" d="M470 217Q475 194 479 172H446L462 215Q462 215 464 220L467 230ZM576 368V16Q576 -4 562.0 -18.0Q548 -32 528 -32H48Q28 -32 14.0 -18.0Q0 -4 0 16V368Q0 388 14.0 402.0Q28 416 48 416H528Q548 416 562.0 402.0Q576 388 576 368ZM153 117 216 272H173L134 166L116 259Q113 271 97 272H33L32 269Q55 263 74 252L110 117ZM247 117 272 272H232L207 117ZM387 167Q387 193 353 210Q341 216 335.5 220.0Q330 224 330.5 229.0Q331 234 336.5 238.0Q342 242 353 242Q369 243 383 236L387 235L393 268Q376 275 357 275Q327 275 308.0 260.5Q289 246 288.5 222.5Q288 199 324 181Q335 176 340.0 171.5Q345 167 345 162Q345 155 337.5 151.0Q330 147 319.5 147.0Q309 147 301.0 148.5Q293 150 283 155L278 158L272 123Q289 115 317 114Q348 114 367.5 128.5Q387 143 387 167ZM528 117 496 272H465Q449 272 444 259L384 117H426L434 140H486L491 117Z"/></svg>',
  '<svg aria-hidden="true" viewBox="0 0 640 512"><path fill="currentColor" transform="translate(0 448) scale(1 -1)" d="M180 245Q180 230 188 214Q191 208 191.0 205.0Q191 202 187 200L174 191Q172 189 169 189Q160 188 148 214Q137 200 120.5 192.5Q104 185 86 185Q75 184 63 189Q47 194 38 206Q27 220 28 241Q26 269 48.0 286.0Q70 303 98 301Q119 301 145 295V311Q148 331 135.5 344.0Q123 357 101 354H100Q80 355 55 344Q48 341 45 342H44Q39 342 39.0 352.0Q39 362 41 366Q46 371 65 377Q86 384 107 384Q138 387 163 367Q183 344 180 314ZM94 213Q116 213 130 224Q140 232 143 243Q145 252 145 266V270Q125 275 106 275Q91 276 79 270Q63 261 64 243Q63 230 71.5 221.0Q80 212 94 213ZM265 190Q255 189 252 200L202 365Q201 369 200.5 373.5Q200 378 204 378H227Q237 379 239 368L275 227L308 368Q310 379 321 378H338Q349 379 351 368L384 225L421 368Q423 379 434 378H453Q460 379 459 370L406 200Q404 188 393 189H375Q364 188 362 200L329 337L296 200Q294 188 283 190ZM538 184Q505 184 481 196Q473 200 473 208V219Q473 228 482 225L486 223Q500 217 511 215Q546 208 567 219L568 220Q577 225 578.5 236.0Q580 247 573 255Q567 260 561.0 262.5Q555 265 537 270L520 276Q507 279 496 288Q476 303 475.5 326.5Q475 350 494.5 367.0Q514 384 545 384Q559 384 575 380Q595 376 601 368Q603 365 603 361V351Q603 344 598 344Q596 345 589 347Q568 356 549 355Q537 356 527 352Q510 346 510 330Q510 318 524 310Q531 306 540 303L553 300Q576 293 583 289Q594 284 603 274Q614 259 613 240Q612 228 608 218Q596 195 567 187Q553 183 539 184ZM579 79Q528 41 456 20Q387 0 320 0Q232 -1 150.0 30.5Q68 62 3 121Q-2 125 1.0 129.0Q4 133 10 130Q82 89 163.0 67.5Q244 46 327 46Q453 47 568 95Q574 98 578.5 95.5Q583 93 583.5 88.0Q584 83 579 79ZM608 112Q599 124 527 115H526Q521 114 520.5 117.5Q520 121 524 125Q543 137 570 142Q592 146 612.5 143.0Q633 140 637.5 135.0Q642 130 639.0 109.5Q636 89 627 68Q615 43 598 28Q594 25 590.5 26.5Q587 28 589 32L590 33Q617 101 608 112Z"/></svg>',
  '<svg aria-hidden="true" viewBox="0 0 496 512"><path fill="currentColor" transform="translate(0 448) scale(1 -1)" d="M166 51Q166 47 160.5 46.5Q155 46 155.0 50.0Q155 54 160 54Q163 54 164.5 53.0Q166 52 166 51ZM135 55Q134 54 135.5 52.5Q137 51 139.0 50.0Q141 49 143.0 50.0Q145 51 145.5 53.5Q146 56 141.0 57.5Q136 59 135 55ZM179 57Q174 56 174.5 53.0Q175 50 176.5 49.5Q178 49 180 49Q185 51 184.5 54.0Q184 57 179 57ZM245 440Q176 440 120.0 408.0Q64 376 32.0 320.0Q0 264 0 196Q0 113 47.0 47.5Q94 -18 170 -43Q178 -45 182.5 -41.0Q187 -37 187 -31L186 30L175 29Q162 27 150 28Q133 30 121 37Q107 45 102 60L98 68Q94 77 88 84Q81 93 74 97L69 101Q64 105 64.5 108.5Q65 112 76 112L83 111Q91 108 98 104Q108 97 114 86Q128 61 154 59Q170 57 187 65Q190 87 203 99Q167 103 149 109Q121 119 107 140Q91 165 91 210Q91 229 96.5 241.5Q102 254 114 269Q110 278 110 292Q108 314 117 336Q126 339 144 332Q157 327 173 318L186 309Q216 318 248.5 318.0Q281 318 312 309L325 318Q341 327 353 332Q371 339 381 336Q389 314 388 292Q387 278 383 268Q397 253 402 243Q409 229 409 210Q409 165 392 139Q377 119 349 109Q331 103 294 99Q311 85 311 53V-31Q311 -37 315.5 -41.0Q320 -45 328 -43Q403 -18 449.5 47.5Q496 113 496 196Q496 264 462 321Q429 376 371.0 408.0Q313 440 245 440ZM97 95Q95 93 98.0 90.0Q101 87 103.0 89.0Q105 91 102.0 94.0Q99 97 97 95ZM86 103Q85 101 88.5 99.0Q92 97 93.0 99.5Q94 102 91.0 103.5Q88 105 86 103ZM119 68Q118 67 118.0 65.0Q118 63 120 61Q124 57 127 60Q128 61 127.5 63.0Q127 65 125.5 66.5Q124 68 122.0 68.5Q120 69 119 68ZM107 82Q105 81 107 76Q109 75 110.5 74.0Q112 73 113 74Q116 76 113 80Q112 82 110.5 82.5Q109 83 107 82Z"/></svg>',
];
const lessons = [
  {
    incident:
      "The primary network switch partly failed. Its backup stayed idle. Messages piled up at the second site. Visa isolated the faulty system and cleared the backlog.",
    question: "Which switch carries the payments?",
    design: "How many nodes does checkout need?",
    harper:
      "The two switches above show two paths for traffic. Each path can reach many Harper nodes. Ten payments a second tells us very little about how many we need.",
    operator:
      "Try a separate three-site design. Sharding divides payments into groups. Replication keeps a copy of each group at every site. Follow one payment as a site goes offline.",
    docs: "learn/developers/taking-a-node-out-of-rotation",
    problem: "The primary still answers pings.",
    fix: "Replace the ping with a checkout check. In this lab, a success rate below 95% sends the next group to the healthy standby.",
  },
  {
    incident:
      "A maintenance command removed more servers than intended in Northern Virginia. Two S3 subsystems needed a restart, disrupting services that depended on them. AWS slowed removals and added minimum capacity checks.",
    question: "Can a maintenance tool reject a change before orders pile up?",
    design: "Check capacity before draining",
    harper:
      "On a Harper cluster, take one node out of rotation through its local /status. Wait for work to finish and verify recovery before moving on.",
    operator:
      "Our maintenance tool must check spare capacity and reject unsafe batches. Packing lanes model that rule. Harper doesn’t set this limit for us.",
    docs: "learn/administration/health-checks-and-traffic-admission",
    problem: "One command closed eight of ten lanes.",
    fix: "Replay the maintenance request with a one-lane limit. Rejecting the whole batch protects capacity. Maintenance has to be rescheduled.",
  },
  {
    incident:
      "A network split left GitHub’s East and West databases with different writes. Switching straight back risked losing data. GitHub kept parts of the service degraded while engineers reconciled the databases.",
    question: "When two shops lose contact, who can promise the last sleigh?",
    design: "Give one region the final say",
    harper:
      "Harper can replicate stock records between regions and catch up after reconnecting. During a split, a local copy can be stale.",
    operator:
      "Our app gives West exclusive authority to reserve this item and checks stock atomically there. Central must wait if it can’t reach West. Replication alone can’t undo a second promise.",
    docs: "reference/v5/replication/overview",
    problem: "Two confirmations for one sleigh.",
    fix: "Replay both sales with a single owner. West can still sell. Central must wait until it can reach West.",
  },
];
const hints = [
  "A heartbeat checks whether the switch responds. Payment monitoring trips below 95% after one second. A backup must be available to take over.",
  "Maintenance requests eight removals. Either safeguard can reject the whole change. Compare both designs at the same order rate.",
  "Local decisions trust each copy. Requiring both blocks sales during a split. With West as owner, only West can sell while disconnected.",
];
const explain = {
  store:
    "Checkout creates new orders for 75 seconds. The last 15 seconds let outstanding work drain.",
  primary:
    "The primary switch forwards payment requests to Site A. A partial failure can drop requests even while it still answers a health check.",
  backup:
    "The backup switch sends traffic to Site B. In standby mode it waits for the primary route to be taken out of service.",
  ledger:
    "Site A processes only the requests that make it through the primary switch.",
  receipts: "Site B can handle ten new payments a second in this simulation.",
  sync: "The two sites exchange updates. A faulty connection creates extra work at Site B. Queued messages are internal updates, never payment retries.",
  lane: "Each running lane packs two gifts per second. Dark lanes process nothing. Gold dots represent packed gifts.",
  queue:
    "Orders wait here until a lane is free. Each gift over five seconds counts as late, even after dispatch.",
  sleigh:
    "Only packed gifts leave. Watch throughput exceed arrivals after recovery as the queue drains.",
  shop: "Two customers request the same last sleigh, first in West and then in Central.",
  stock:
    "Each database displays its own view of the same physical item. Replication normally keeps both copies aligned.",
  reserve:
    "A promise is a confirmed sale. If both shops promise the only sleigh, one customer needs a replacement or refund.",
};
let archive,
  k = 0,
  config,
  base,
  frames,
  t = 0,
  progress = 0,
  running = false,
  speed = 4,
  flow = 0.16,
  last = 0,
  motion = [],
  events = [];
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
function baseline(c) {
  return k === 0
    ? { ...defaults[0], fault: c.fault }
    : k === 1
      ? { ...defaults[1], rate: c.rate }
      : defaults[k];
}
function configuration() {
  return Object.assign(
    {},
    defaults[k],
    Object.fromEntries(
      options[k].map(([id]) => [
        id,
        k === 1 ? Number($(id).value) : $(id).value,
      ]),
    ),
  );
}
function logic() {
  const draft = configuration();
  const a = baseline(draft);
  const format = (o) => JSON.stringify(o, null, 2);
  $("before").textContent = format(a);
  $("after").textContent = format(draft);
  $("policyCode").textContent = [routePayment, lanesAfterChange, acceptSale][
    k
  ].toString();
  $("codeTitle").textContent = [
    "What triggers a switch?",
    "When should maintenance stop?",
    "Who can promise the last item?",
  ][k];
  $("why").textContent = hints[k];
  $("readout").textContent = [
    "This fictional replay models manual isolation at 35s, a fully capable backup and no automatic retries. The sync queue grows by two messages per second during partial failure and drains at two per second after isolation. A switch protects future payments. It cannot recover a failed purchase.",
    "Compare capacity with arrival rate. Restoring service ends the outage only when the last delayed job clears.",
    "The two shops start with identical snapshots. Only two buyers compete. A blocked buyer can try again after reconnection. The demo does not automatically retry.",
  ][k];
  $("hint").textContent =
    "Each setting replays the same incident and pauses at this second.";
  if (k === 0) {
    $("signal").disabled = config.mode === "single";
    $("hint").textContent =
      "Changing a setting replays the same shoppers up to this second.";
    $("contrast").textContent =
      config.fault === "offline"
        ? "Compare a partial failure →"
        : "What if the switch went offline? →";
  }
}
function applyDesign() {
  config = configuration();
  setup(t);
}
function openCase(index) {
  k = index;
  for (const id of ["batch", "step", "guide", "recovery"])
    $(id).hidden = k !== 0;
  $("scale").hidden = k !== 0;
  const lesson = lessons[k];
  $("intro").textContent =
    "Three real outages, simulated at Santa & Co. Watch what happened, then replay with a fix.";
  $("origin").hidden = false;
  $("source").textContent = cases[k].source;
  $("incident").textContent = lesson.incident;
  $("account").href = cases[k].url;
  for (const field of ["design", "harper", "operator"])
    $(field).textContent = lesson[field];
  $("docs").href = "https://docs.harperdb.io/" + lesson.docs;
  for (const id of ["controls", "evidence", "logic"]) $(id).open = false;
  $("settingsTitle").textContent =
    k === 0 ? "What should the router do?" : "Test a different design";
  $("step").onclick = () => seek(Math.min(90, t + 1));
  $("contrast").onclick = () => {
    $("fault").value = config.fault === "offline" ? "partial" : "offline";
    if (t < 16 || t >= 60) t = 16;
    applyDesign();
  };

  running = false;
  config = { ...defaults[k] };
  $("cases").innerHTML = titles
    .map(
      (x, i) =>
        `<button aria-pressed="${k === i}">${logos[i]}<span><small>${cases[i].source.split(" · ")[0]}</small>${x}</span></button>`,
    )
    .join("");
  Array.from($("cases").children).forEach(
    (el, i) => (el.onclick = () => openCase(i)),
  );
  $("settings").innerHTML = options[k]
    .map(
      ([id, name, list]) =>
        `<label>${name}<select id="${id}">${Object.entries(list)
          .map(([val, title]) => `<option value="${val}">${title}</option>`)
          .join("")}</select></label>`,
    )
    .join("");
  for (const [id] of options[k]) {
    $(id).value = config[id];
    $(id).onchange = applyDesign;
  }
  $("map").scrollLeft = 0;
  events = [
    [
      [0, "Start"],
      [15, "Fault"],
      [35, "Isolate"],
      [60, "Restore"],
      [90, "Report"],
    ],
    [
      [0, "Start"],
      [15, "Closure"],
      [35, "Queue"],
      [60, "Restore"],
      [90, "Report"],
    ],
    [
      [0, "Start"],
      [15, "Split"],
      [40, "Sale"],
      [60, "Sync"],
      [90, "Report"],
    ],
  ][k];
  $("jumps").innerHTML = events
    .map(
      ([n, name]) =>
        `<button style="left:${(100 * n) / 90}%" aria-label="${name} · ${n}s">${name}</button>`,
    )
    .join("");
  Array.from($("jumps").children).forEach(
    (el, i) => (el.onclick = () => seek(events[i][0])),
  );
  $("speed").textContent = speed + "×";
  setup();
}
function setup(second = 0) {
  const orders = archive[k][0].orders;
  if (k === 0)
    $("jumps").children[2].textContent =
      config.mode === "single"
        ? "Impact"
        : needsChange()
          ? "Isolate"
          : "Compare";
  if (k === 1) $("jumps").children[1].textContent = "Request";
  Array.from($("jumps").children).forEach((el, i) =>
    el.setAttribute("aria-label", el.textContent + " · " + events[i][0] + "s"),
  );
  base = simulate(k, baseline(config), orders);
  frames = simulate(k, config, orders);
  $("report").hidden = true;
  $("inspect").textContent = [
    "Dots show direction, not individual counts. Red stops at the ×. A dashed path carries no payments. Select a building for details.",
    "Select a lane or the loading dock. Boxes are orders waiting to be packed. After five seconds, a gift counts as late.",
    "Select a shop or database. The two inventory counts describe one toy, not two.",
  ][k];
  if (k === 0) {
    $("retryResult").textContent = "";
    $("retry").disabled = false;
    $("retry").onclick = () => {
      const path = routePayment(
        { slot: 0 },
        config.mode,
        config.signal,
        frames[60].health,
      );
      $("retryResult").textContent =
        "At 60s the " +
        (config.mode === "both" ? "primary switch" : path + " switch") +
        " is healthy. The new attempt succeeds. One payment, one receipt. The earlier failure stays in the history. This separate example doesn’t change the replay totals.";
      $("retry").disabled = true;
    };
    $("follow").textContent =
      frames[16].errors === 0
        ? "At 16s, traffic switches. New shoppers can pay, but #2650 still needs to try again."
        : "At 16s, ten different shoppers arrive. #2650 isn’t in that group. The router doesn’t retry the failed cart.";
    $("inspect").textContent =
      "Each shopper takes one path. Arrows show direction. A red × ends a failed attempt. Dashed paths are idle.";
  }
  logic();
  seek(second);
}
function narrative(f) {
  if (k === 0) {
    const both = config.mode === "both",
      single = config.mode === "single",
      offline = config.fault === "offline";
    if (t < 15)
      return [
        both
          ? "Two switches share the load."
          : "Follow ten payments each second.",
        both
          ? "Five payments go to each site. Watch the top switch at 15 seconds."
          : single
            ? "Only the primary switch connects checkout to Site A."
            : "The primary switch sends all ten payments to Site A. The backup is ready but idle. Watch the top switch.",
      ];
    if (t >= 60)
      return [
        t >= 75 ? "Checkout has closed." : "The primary switch is back online.",
        (t >= 75
          ? f.paid + " shoppers paid. "
          : both
            ? "Both sites share traffic again. "
            : "Site A handles all ten payments again. ") +
          f.failed +
          " earlier attempts failed before a charge. Those shoppers must retry.",
      ];
    if (f.errors)
      return [
        offline
          ? "The primary switch went offline."
          : "The primary switch drops " +
            f.errors +
            " of " +
            (f.primary + f.errors) +
            " payments.",
        single
          ? "There is no backup path. Payments keep failing until repairs finish at 60s."
          : offline
            ? "The switch stops replying. The next health check sends new payments to Site B."
            : config.signal === "purchases"
              ? "The first errors trigger the payment check. Watch the lower route take over."
              : (both
                  ? "Site B keeps its five shoppers. "
                  : "The backup stays idle. ") +
                "The damaged switch still answers pings. Sync messages pile up at Site B until operators intervene at 35s.",
      ];
    const manual = config.signal === "pulse" && !offline;
    return [
      manual
        ? "Operators isolated the faulty switch."
        : offline
          ? "The failed ping triggered the backup."
          : "Payment checks caught the fault at 16s.",
      "All ten new payments reach Site B. " +
        (f.pending
          ? "The yellow bar shrinks as Site B clears old updates. These are separate from failed payments."
          : "The sync queue is clear. " +
            f.failed +
            " failed carts still need a retry."),
    ];
  }
  if (k === 1) {
    if (t < 15)
      return [
        "How much spare capacity is enough?",
        config.rate +
          " gifts arrive each second. Ten lanes can pack 20. An elf is about to request maintenance on eight lanes.",
      ];
    if (f.fault)
      return f.lanes === 10
        ? [
            "The request was rejected",
            "Removing eight lanes would violate a safeguard. All ten lanes stay open.",
          ]
        : [
            "Eight lanes went dark",
            f.incoming +
              " orders arrive each second. Only four can leave. The dock gains " +
              (f.incoming - 4) +
              " gifts every second.",
          ];
    return f.queue
      ? [
          "The machines are back. Are we done?",
          f.queue +
            " gifts still wait. The workshop can now clear " +
            (20 - f.incoming) +
            " extra gifts per second.",
        ]
      : [
          "The dock is clear",
          f.peak
            ? "The queue cleared " +
              (f.cleared - 59) +
              " seconds after the lanes came back. Late deliveries remain on the record."
            : "No queue formed. The safety check preserved capacity.",
        ];
  }
  if (t < 15)
    return [
      "One toy, two storefronts",
      "Both shops see the last sleigh. The line between the databases carries inventory updates, not orders. Each shop serves its own customers.",
    ];
  if (t < 24)
    return [
      "The connection breaks",
      "Both databases are running. Neither can see the other’s updates. A West shopper is about to buy.",
    ];
  if (t < 40)
    return f.sales.length
      ? [
          "West promises the sleigh",
          "West has zero left. Central still displays one because the sale cannot cross the broken link. What will Central do?",
        ]
      : [
          "West pauses the sale",
          "Requiring both databases protects inventory, but a shopper cannot check out while the link is down.",
        ];
  if (t < 60)
    return f.sales.length === 2
      ? [
          "Two buyers got a confirmation",
          "Central trusted its stale copy. Two shops have promised the same sleigh, even though both now display zero.",
        ]
      : [
          "Central cannot confirm",
          f.sales.length
            ? "Only West can authorize a sale. Central must wait until it can reach West."
            : "Both buyers are blocked. The stock is safe, but neither shopper has a confirmation.",
        ];
  return f.conflict
    ? [
        "Matching counts hid a conflict",
        "Comparing order IDs reveals two promises for one toy. Sync cannot undo a confirmation. One buyer needs a refund or replacement.",
      ]
    : [
        "The copies agree again",
        f.blocked +
          " requests were blocked. Those shoppers must retry. No oversell occurred.",
      ];
}
function report() {
  const final = frames[90],
    original = base[90];
  const rows = [
    [
      ["failed", "Failed attempts"],
      ["peakPending", "Peak sync backlog"],
      ["paid", "Receipts"],
      ["diverted", "Backup approvals"],
    ],
    [
      ["peak", "Peak backlog"],
      ["late", "Late gifts"],
      ["completed", "Dispatched"],
      ["queue", "Still waiting"],
    ],
    [
      ["confirmed", "Confirmed sales"],
      ["blocked", "Blocked buyers"],
      ["conflict", "Oversold units"],
    ],
  ][k];
  const value = (f, key) => (key === "confirmed" ? f.sales.length : f[key]);
  const compare = rows.some(
    ([key]) => value(original, key) !== value(final, key),
  );
  $("table").innerHTML =
    `<table><thead><tr><th>Impact</th>${compare ? "<th>Original</th>" : ""}<th>This run</th></tr></thead><tbody>` +
    rows
      .map(
        ([key, label]) =>
          `<tr><td>${label}</td>${compare ? `<td>${value(original, key)}</td>` : ""}<td>${value(final, key)}</td></tr>`,
      )
      .join("") +
    "</tbody></table>";
  $("result").textContent = [
    final.failed + " failed payments",
    final.late + " gifts missed the target",
    final.conflict
      ? "Two promises for one toy"
      : final.blocked +
        (final.blocked === 1 ? " buyer had to wait" : " buyers had to wait"),
  ][k];
  $("lesson").textContent = [
    k === 0
      ? config.mode === "single"
        ? "No second server was available to take traffic."
        : config.fault === "offline"
          ? "Both checks can detect a complete outage here. Try a partial failure to see why the choice matters."
          : config.signal === "pulse"
            ? "Operators intervened at 35s. Test whether checking payment results could switch traffic sooner."
            : "Checking purchases moves new traffic after a one-second delay. It does not retry failed carts."
      : "",
    final.peak
      ? "Try limiting how many lanes one command can remove. Restoring capacity alone leaves a backlog."
      : "The safety check rejected the entire request. Maintenance must be rescheduled in smaller batches.",
    final.conflict
      ? "Try assigning ownership or requiring agreement. Compare how many people can still buy."
      : "Preventing overselling costs availability. Ownership allows one region to continue while requiring both stops both.",
  ][k];
  const c = cases[k];
  $("history").innerHTML =
    `<b>Historical inspiration • ${c.source}</b><p>${c.history} ${k === 2 ? "The last-sleigh conflict is a fictional inventory example. GitHub’s incident involved database replication and delayed jobs." : "The numbers above belong to the simulation."}</p><a target="_blank" rel="noopener" href="${c.url}">Read the original postmortem ↗</a>`;
  $("report").hidden = false;
}
function explainMoment(f) {
  const box = $("decision");
  box.hidden = k === 2;
  $("outcome").hidden = k === 2;
  if (k === 2) return;
  const pay = k === 0,
    original = base[90],
    result = frames[90];
  const difference = pay
    ? original.failed - result.failed
    : original.late - result.late;
  let headline, reason;
  if (pay) {
    const both = config.mode === "both",
      single = config.mode === "single";
    const a = both ? "A" : "primary",
      b = both ? "B" : "standby";
    headline =
      t >= 75
        ? "No new shoppers"
        : single
          ? "All 10 to primary · no backup"
          : f.primary +
            f.errors +
            " to " +
            a +
            " · " +
            f.backup +
            " to " +
            b +
            " · " +
            f.errors +
            " failed";
    reason =
      "The red × marks attempts stopped before a charge. The gold bar tracks internal sync messages.";
    renderBatch(f);
  } else {
    const delta = f.incoming - f.sent;
    headline =
      f.incoming +
      " in − " +
      f.sent +
      " out = " +
      (delta > 0 ? "+" + delta : delta < 0 ? "−" + -delta : "0") +
      " in queue this second";
    reason =
      t < 15
        ? "Ten lanes can pack 20 gifts per second. At 15s, maintenance asks to close eight."
        : f.fault
          ? f.lanes === 10
            ? "Safety check rejected the change. All ten lanes are open."
            : "Two lanes × 2 gifts/s = 4 out. Extra orders pile up on the dock."
          : f.queue
            ? "All lanes are back, but " +
              f.queue +
              " orders still need packing."
            : "No orders remain on the dock.";
  }
  $("balance").textContent = headline;
  $("reason").textContent = reason;
  $("outcome").textContent = pay
    ? "Across all 750 shoppers, " +
      result.failed +
      " fail. " +
      (difference > 0
        ? difference + " fewer than standby with heartbeat."
        : difference < 0
          ? -difference + " more than standby with heartbeat."
          : "")
    : "Full run • " +
      result.late +
      " gifts waited over 5 seconds. " +
      (difference
        ? difference + " fewer late gifts at the same order rate."
        : "Peak queue of " + result.peak + " gifts.");
}
function renderBatch(f) {
  const both = config.mode === "both";
  $("step").disabled = t === 90;

  $("batchTitle").textContent = f.trace.length
    ? "Second " + t + " • ten new shoppers"
    : "Checkouts closed";
  $("tickets").innerHTML = f.trace
    .map(
      (o) =>
        `<span class="${o.lost ? "lost" : "paid"}"><small>#${o.id}</small>${o.path === "primary" ? (both ? "A" : "Primary") : both ? "B" : "Standby"} <strong>${o.lost ? "×" : "✓"}</strong></span>`,
    )
    .join("");
  const prev = frames[t - 1]?.failed || 0;
  $("receipt").textContent = f.errors
    ? `${prev} earlier failures + ${f.errors} new = ${f.failed} total. Each failed shopper sees “Try again.” No charge, no receipt. No automatic retry.`
    : f.failed
      ? `No new failures. The ${f.failed} earlier failed carts remain unpaid. They aren’t being tried again.`
      : "Each checkmark is one charge and one receipt. Each shopper uses just one site.";
  $("proof").textContent = f.failed
    ? "Follow checkout #2650 • failed at 15s. No charge."
    : "Each shopper takes one path through a switch to a payment site.";
  if (f.failed)
    $("proof").innerHTML +=
      '<br><a href="#recovery">What happens to that shopper? ↓</a>';
}
function positions(fraction) {
  for (const [el, x, y, X, Y, offset] of motion) {
    const u = (fraction + offset) % 1;
    el.setAttribute("cx", x + (X - x) * u);
    el.setAttribute("cy", y + (Y - y) * u);
  }
}
function needsChange() {
  if (k === 0)
    return (
      config.mode === "single" ||
      (config.fault === "partial" && config.signal === "pulse")
    );
  if (k === 1) return frames[15].lanes === 2;
  return config.policy === "local";
}
function demonstrate() {
  if (k === 0) {
    if (config.mode === "single") $("mode").value = "standby";
    $("signal").value = "purchases";
  } else if (k === 1) $("limit").value = 1;
  else $("policy").value = "owner";
  t = 0;
  applyDesign();
  play();
}
function response(f) {
  const original = needsChange();
  let [title, line] = narrative(f);
  const event = events.reduce(
    (active, [start], i) => (t >= start ? i : active),
    0,
  );
  Array.from($("jumps").children).forEach((el, i) =>
    el.setAttribute("aria-current", i === event ? "step" : "false"),
  );
  if (!original && t < 15) {
    line = [
      config.fault === "offline"
        ? "The switch will stop responding at 15s. Watch the lower route take over."
        : "Same switch fault. This time, check how many payments succeed. Below 95%, send the next group to Site B.",
      "Replay the same request to close eight lanes. Watch the maintenance tool reject it before any lanes close.",
      config.policy === "owner"
        ? "This time, only West can confirm a sale. Watch what happens when Central loses contact."
        : "Both shops must agree to a sale. Watch what happens when the link breaks.",
    ][k];
  }
  if (k === 0 && !original && t >= 35 && t < 60) {
    title = "At 35s, the original run finally switched.";
    line =
      config.fault === "offline"
        ? "Both checks spotted the offline switch. Each moved new payments to Site B at 16s."
        : "Payment checks moved traffic at 16s. The original run had " +
          base[t].failed +
          " failed payments. This run had " +
          f.failed +
          ".";
    if (config.fault === "offline")
      title = "Both checks caught the outage at 16s.";
  }
  let action = t === 0 ? "▶ Play incident" : "▶ Resume";
  if (t === 90) {
    title =
      !original && k === 0 && base[t].failed > f.failed
        ? base[t].failed - f.failed + " more shoppers paid successfully."
        : $("result").textContent;
    line = $("lesson").textContent;
    action = original
      ? [
          "Replay with payment checks →",
          "Replay with a lane limit →",
          "Replay with one owner →",
        ][k]
      : "▶ Replay original";
  }
  $("change").textContent = title;
  $("impact").textContent = line;
  $("play").textContent = running ? "Ⅱ Pause" : action;
  $("phase").textContent =
    (original ? "Simulation" : "With fix") +
    " • " +
    $("jumps").children[event].textContent;
  const metric = (v) =>
    k === 0 ? v.failed : k === 1 ? v.queue : v.sales.length;
  $("meter").textContent =
    (original ? "" : metric(base[t]) + " → ") +
    metric(f) +
    [" failed", " waiting", " confirmed"][k];
  $("clock").textContent =
    "0" +
    Math.floor(t / 60) +
    ":" +
    String(t % 60).padStart(2, "0") +
    " / 01:30";
  $("time").value = t;
}
function render() {
  const f = frames[t];
  const [title, story] = narrative(f);
  $("title").textContent = title;
  $("story").textContent = story;
  const values =
    k === 0
      ? {
          "Paid total": f.paid,
          "Failed total": f.failed,
          "Failed / sec": f.errors,
          [config.mode === "both" ? "B / sec" : "Backup / sec"]: f.backup,
        }
      : k === 1
        ? {
            "In / sec": f.incoming,
            "Out / sec": f.sent,
            Waiting: f.queue,
            Late: f.late,
          }
        : {
            "West stock": f.stock.West,
            "Central stock": f.stock.Central,
            Promises: f.sales.length,
            Blocked: f.blocked,
          };
  $("stats").innerHTML = Object.entries(values)
    .map(
      ([label, value]) => `<div><b>${label}</b><strong>${value}</strong></div>`,
    )
    .join("");
  const first = f.trace?.[0];
  $("proof").textContent =
    k === 0
      ? first
        ? "Checkout #" +
          first.id +
          " → " +
          first.path +
          (first.lost
            ? " → stopped. No debit, no receipt."
            : " → ledger → receipt.")
        : "Checkout closed. All attempts accounted for."
      : k === 1
        ? "Floor log • " +
          f.lanes +
          " lanes × 2 gifts/s = " +
          f.lanes * 2 +
          " capacity/s. Peak queue " +
          f.peak +
          "."
        : "Order journal • " +
          (f.sales.length
            ? f.sales.join(" + ") + " confirmed."
            : "No confirmed orders.") +
          " " +
          f.blocked +
          " blocked.";
  const map = $("map"),
    left = map.scrollLeft;
  map.innerHTML = draw(k, f, config);
  map.scrollLeft = left;
  motion = Array.from(map.querySelectorAll("[data-motion]"), (el) => [
    el,
    ...el.dataset.motion.split(",").map(Number),
  ]);
  positions(flow);
  explainMoment(f);
  $("inspect").hidden = true;
  $("report").hidden = t !== 90;
  if (t === 90) report();
  response(f);
}
function showPlayer() {
  const rect = $("desk").getBoundingClientRect();
  if (rect.top < 0 || rect.bottom > innerHeight - 12)
    $("desk").scrollIntoView({ block: "center" });
}
function advance() {
  if (running) return play();
  if (t === 90 && needsChange()) demonstrate();
  else {
    if (t === 90) openCase(k);
    play();
  }
  showPlayer();
}
function seek(n) {
  running = false;
  t = n;
  progress = 0;
  render();
}
function tick(now) {
  if (!running) return;
  const elapsed = Math.min(80, now - last);
  progress += (elapsed * speed) / 1000;
  if (!reduced) flow = (flow + elapsed / 2000) % 1;
  last = now;
  if (progress >= 1) {
    progress--;
    t++;
    if (t >= 90) {
      running = false;
      progress = 0;
    }
    render();
  }
  if (running) {
    if (!reduced) positions(flow);
    raf = requestAnimationFrame(tick);
  }
}
let raf;
function play() {
  if (running) {
    running = false;
    render();
    return;
  }
  if (t === 90) seek(0);
  running = true;
  globalThis.adventPulse?.("play");
  last = performance.now();
  $("play").textContent = "Ⅱ Pause";
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(tick);
}
function inspect(event) {
  const el = event.target.closest("[data-site]");
  if (!el) return;
  if (running) play();
  $("inspect").textContent = explain[el.dataset.site];
  $("inspect").hidden = false;
}
async function start() {
  const r = await fetch("./api/recordings");
  if (!r.ok) throw Error("Recording HTTP " + r.status);
  archive = readRecordings(await r.json());
  $("map").onclick = inspect;
  $("map").onkeydown = (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      inspect(e);
    }
  };
  $("play").onclick = advance;
  document.querySelector('a[href="#logic"]').onclick = () =>
    ($("logic").open = true);
  $("speed").onclick = () => {
    speed = speed === 8 ? 1 : speed * 2;
    $("speed").textContent = speed + "×";
  };
  $("time").oninput = (e) => seek(+e.target.value);
  $("reset").onclick = () => seek(0);
  $("original").onclick = () => {
    for (const [id] of options[k]) $(id).value = defaults[k][id];
    applyDesign();
  };
  $("run").onclick = () => {
    config = configuration();
    setup();
    play();
    showPlayer();
  };
  $("next").onclick = () => {
    openCase((k + 1) % 3);
    $("cases").scrollIntoView();
  };
  $("logic").querySelector("a").onclick = () =>
    ($("code-walkthrough").parentElement.open = true);
  openCase(0);
  import("./scale.js?v=lab15")
    .then(({ mountScale }) => mountScale($("scale")))
    .catch(() => {
      $("scale").textContent = "Scale model unavailable. Reload to retry.";
    });
  if (location.hash === "#logic") $("logic").open = true;
  $("desk").hidden = false;
  $("loading").hidden = true;
}
start().catch((e) => {
  $("loading").textContent = "Could not start the lab. " + e.message;
  console.error(e);
});
