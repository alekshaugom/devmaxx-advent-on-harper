if (location.hostname === "127.0.0.1" && Number(location.port) >= 20000) {
  document.querySelector(".page-links a").href =
    "https://2026.devmaxx-advent.harperfabric.com/";
}
const $ = (id) => document.getElementById(id);
const shareCount = (n) => n + (n === 1 ? " share" : " shares");
const money = (n) =>
  (n / 100).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const color = (n) => (n >= 0 ? "up" : "down");
const delta = (s) =>
  `<span class="${color(s.price - s.base)}">${s.price >= s.base ? "+" : ""}${((s.price / s.base - 1) * 100).toFixed(2)}%</span>`;
const clock = (t) => new Date(t).toISOString().slice(11, 19);
const metric = (label, value) =>
  `<div><small>${label}</small><strong>${value}</strong></div>`;
let state,
  index = 0,
  side = "buy",
  range = 30,
  tab = 0,
  writing = false,
  reading = false,
  serial = 0;
const stock = () => state.stocks[index];
const icons = [
  "M4 9h24v6H4zM6 15v13h20V15M16 9v19M16 9C1 9 10-4 16 9C22-4 31 9 16 9",
  "M3 25h22q4 0 4-4M3 6h4l4 14h14l3-9H9M13 20v5m9-5v5",
  "M16 2l9 12h-5l9 11H3l9-11H7zM16 25v5",
  "M2 11L16 3l14 8zM7 15v9m6-9v9m6-9v9m6-9v9M3 28h26",
  "M5 3v8l6 6M2 9l9 2V5m16-2v8l-6 6m9-8-9 2V5M9 16h14l-3 11h-8zM15 23h2",
  "M9 25a7 7 0 0 1-1-14 9 9 0 0 1 17 2 6 6 0 0 1-1 12zM16 14v7m-3-4 3-3 3 3",
];
function graph(values, large, trend) {
  const w = large ? 660 : 76,
    h = large ? 183 : 28;
  const min = Math.min(...values) - 2,
    max = Math.max(...values) + 2;
  const y = (v) => h - ((v - min) * h) / (max - min);
  const line = values
    .map((v, i) => [(i * w) / Math.max(1, values.length - 1), y(v)].join(","))
    .join(" ");
  const grid = large
    ? [0, 1, 2, 3, 4]
        .map(
          (i) =>
            `<path d="M0 ${(h * i) / 4}h${w}" stroke="#263841" stroke-dasharray="4 4"/><text x="672" y="${(h * i) / 4 + 4}" fill="#98adb8" font-size="12">${money(max - ((max - min) * i) / 4)}</text>`,
        )
        .join("")
    : "";
  return `<svg class="${trend}" viewBox="${large ? "-2 -11 732 208" : "0 0 76 28"}" aria-hidden="true">${grid}
 ${large ? `<defs><linearGradient id="area" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".31"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs><polygon points="0,${h} ${line} ${w},${h}" fill="url(#area)"/><circle cx="${w}" cy="${y(values.at(-1))}" r="4" fill="currentColor"/>` : ""}
 <polyline points="${line}" fill="none" stroke="currentColor" stroke-width="${large ? 2.5 : 1.6}" stroke-linejoin="round"/></svg>`;
}
// Suggest the final price level needed for the requested size. A manual
// limit stays fixed, including when the book changes during a refresh.
function quote(s, side, prefix, suggest) {
  const buy = side === "buy";
  const input = $(prefix + "price");
  const qty = Number($(prefix + "qty").value);
  const levels = s[buy ? "sell" : "buy"];
  const own = levels.findIndex((o) => o.mine);
  const available = levels.slice(0, own < 0 ? levels.length : own);
  if (suggest && !input.dataset.manual) {
    let left = qty;
    const last =
      available.find((o) => (left -= o.qty) <= 0) ?? available.at(-1);
    input.value = ((last?.price ?? s.price) / 100).toFixed(2);
  }
  const limit = Math.round(Number(input.value) * 100);
  const matches = available.filter((o) =>
    buy ? o.price <= limit : o.price >= limit,
  );
  const fills = Math.min(
    qty,
    matches.reduce((n, o) => n + o.qty, 0),
  );
  const hint = $(prefix + "estimate");
  hint.textContent =
    !Number.isInteger(qty) || qty < 1 || !limit
      ? ""
      : own >= 0 &&
          (buy ? levels[own].price <= limit : levels[own].price >= limit)
        ? "Cancel your opposite order before crossing it."
        : fills +
          " of " +
          qty +
          " at this limit in the visible book" +
          (fills < qty ? " · " + (qty - fills) + " may wait" : "");
  hint.classList.toggle("partial", fills < qty);
}
function ticket(reset = false, suggest = false) {
  const s = stock(),
    buy = side === "buy";
  if (reset) delete $("price").dataset.manual;
  quote(s, side, "", reset || suggest);
  $("trade").textContent = "Trade " + s.symbol;
  $("sides")
    .querySelectorAll("button")
    .forEach((b) => b.setAttribute("aria-pressed", b.dataset.side === side));
  $("submit").className = side;
  $("submit").textContent = (buy ? "Buy " : "Sell ") + s.symbol;
  $("costLabel").textContent = buy ? "Maximum cost" : "Minimum proceeds";
  $("cost").textContent =
    money(Math.round(Number($("price").value) * 100) * Number($("qty").value)) +
    " SB";
  $("position").textContent =
    "You own " +
    state.shares[s.symbol] +
    " " +
    s.symbol +
    " " +
    (state.shares[s.symbol] === 1 ? "share" : "shares");
  $("funds").textContent =
    "Available · " +
    (buy
      ? money(state.free.cash) + " SB"
      : shareCount(state.free.shares[s.symbol]));
}
let holding = null;
function holdingSummary(suggest = false) {
  if (!holding) return;
  const { symbol, side } = holding,
    buy = side === "buy";
  quote(
    state.stocks.find((s) => s.symbol === symbol),
    side,
    "holding-",
    suggest,
  );
  const free = state.free.shares[symbol],
    qty = $("holding-qty");
  qty.max = buy ? 100 : Math.min(100, free);
  $("holding-title").textContent = (buy ? "Buy more " : "Sell ") + symbol;
  $("holding-available").textContent = buy
    ? money(state.free.cash) + " SB available"
    : free + " of " + state.shares[symbol] + " available to sell";
  $("holding-total-label").textContent = buy
    ? "Maximum cost"
    : "Minimum proceeds";
  $("holding-total").textContent =
    money(
      Number(qty.value) * Math.round(Number($("holding-price").value) * 100),
    ) + " SB";
  $("holding-confirm").textContent = (buy ? "Buy " : "Sell ") + symbol;
  $("holding-confirm").disabled = writing || (!buy && !free);
}
function closeHolding() {
  holding = null;
  $("holding-ticket").hidden = true;
  $("notice").textContent = "";
  $("ticket").append($("notice"));
}
function openHolding(symbol, side) {
  delete $("holding-price").dataset.manual;
  holding = { symbol, side };
  $("holding-qty").value = 1;
  $("holding-ticket").hidden = false;
  $("holding-ticket").dataset.side = side;
  $("notice").textContent = "";
  $("holding-result").append($("notice"));
  holdingSummary(true);
  $("holding-ticket").scrollIntoView({ block: "nearest" });
  $("holding-qty").focus({ preventScroll: true });
  $("holding-qty").select();
}
$("holding-ticket").oninput = ({ target }) => {
  if (target.id === "holding-price") target.dataset.manual = "yes";
  holdingSummary(target.id === "holding-qty");
};
$("holding-ticket").onsubmit = (e) => {
  e.preventDefault();
  if (holding)
    send("place", {
      ...holding,
      qty: Number($("holding-qty").value),
      price: Math.round(Number($("holding-price").value) * 100),
    });
};
$("holding-close").onclick = () => {
  if (writing) return;
  const trigger = holding;
  closeHolding();
  if (trigger)
    document
      .querySelector(
        '[data-holding="' +
          trigger.symbol +
          '"][data-action="' +
          trigger.side +
          '"]',
      )
      ?.focus();
};
function mark(s) {
  return s.mark ?? s.prints[0]?.price ?? s.price;
}
function priceLabel(s) {
  const at = s.mark === undefined ? s.prints[0]?.at : s.markAt;
  return (
    money(mark(s)) +
    "<small>" +
    (at
      ? "Trade · " +
        new Date(at).toLocaleString("en-US", {
          month: "short",
          day: "numeric",
          hour: "numeric",
          minute: "2-digit",
          second: "2-digit",
        })
      : "Close · " + state.dates.at(-1)) +
    "</small>"
  );
}
function gain(s) {
  const avg = state.average?.[s.symbol];
  if (!avg) return '<span title="Purchase history incomplete">—</span>';
  const change = Math.round((mark(s) - avg) * state.shares[s.symbol]);
  const sign = change > 0 ? "+" : "";
  const pct = change ? (mark(s) / avg - 1) * 100 : 0;
  return `<span class="${change ? color(change) : ""}" title="Average paid: ${money(avg)} SB">${sign}${money(change)}<small>${sign}${pct.toFixed(2)}%</small></span>`;
}
function portfolio() {
  holdingSummary();
  $("summary").innerHTML =
    metric(
      "Share value",
      money(
        state.stocks.reduce((v, s) => v + state.shares[s.symbol] * mark(s), 0),
      ) + " SB",
    ) +
    metric("Reserved for bids", money(state.cash - state.free.cash) + " SB") +
    metric("Available at bank", money(state.free.cash) + " SB");
  $("tabs").innerHTML = [
    "My stocks (" +
      state.stocks.filter((s) => state.shares[s.symbol] > 0).length +
      ")",
    "Open orders (" + state.open.length + ")",
    "My trades",
    "Leaderboard",
  ]
    .map(
      (t, i) =>
        `<button data-tab="${i}" aria-pressed="${i === tab}">${t}</button>`,
    )
    .join("");
  const table = (headers, rows, empty) =>
    rows.length
      ? `<table><thead><tr>${headers.map((h) => "<th>" + h + "</th>").join("")}</tr></thead><tbody>${rows.map((r) => "<tr>" + r.map((c) => "<td>" + c + "</td>").join("") + "</tr>").join("")}</tbody></table>`
      : `<p>${empty}</p>`;
  $("details").classList.toggle("holdings", tab === 0);
  $("details").innerHTML = [
    table(
      [
        "Stock",
        "Owned",
        "Available",
        "Game price (SB)",
        "Value (SB)",
        "Gain / loss (SB)",
        "Trade",
      ],
      state.stocks.flatMap(({ symbol: s, price: p }, i) =>
        state.shares[s]
          ? [
              [
                `<button data-index="${i}">${s} ↗</button>`,
                state.shares[s] +
                  (state.open.some((o) => o.symbol === s && o.side === "buy")
                    ? "<small>+" +
                      state.open
                        .filter((o) => o.symbol === s && o.side === "buy")
                        .reduce((n, o) => n + o.qty, 0) +
                      " pending</small>"
                    : ""),
                state.free.shares[s],
                priceLabel(state.stocks[i]),
                money(mark(state.stocks[i]) * state.shares[s]),
                gain(state.stocks[i]),
                `<div class="holding-actions">
                <button data-holding="${s}" data-action="buy" aria-label="Buy more ${s}">Buy more</button>
                <button data-holding="${s}" data-action="sell" aria-label="Sell ${s}" ${state.free.shares[s] ? "" : 'disabled title="All shares are reserved in Open orders"'}>Sell</button>
                </div>`,
              ],
            ]
          : [],
      ),
      state.open.length
        ? "No shares held. Check Open orders to see what’s waiting."
        : "No shares yet. Choose a stock below and buy at the lowest ask for an immediate match if it’s still available.",
    ),
    table(
      ["Order", "Stock", "Waiting", "Limit", ""],
      state.open.map((o) => [
        "#" + o.id,
        o.symbol,
        o.side + " " + o.qty,
        money(o.price),
        `<button data-cancel="${o.id}">Cancel</button>`,
      ]),
      "No open orders. Unfilled shares will appear here.",
    ),
    table(
      ["UTC", "Stock", "Filled", "Price", "Total (SB)"],
      state.history.map((t) => [
        new Date(t.at).toISOString().slice(5, 10) + " " + clock(t.at),
        t.symbol,
        t.side + " " + t.qty,
        money(t.price),
        (t.side === "buy" ? "−" : "+") + money(t.qty * t.price),
      ]),
      "No trades yet. Choose an ask in the order book to try a buy.",
    ),
    table(
      ["Rank", "Trader", "Value (SB)"],
      state.leaders.map((l, i) => [
        i + 1,
        l.name + (l.me ? " · You" : ""),
        money(l.value),
      ]),
    ),
  ][tab];
}
function render(reset = false) {
  const focus = document.activeElement;
  const s = stock();
  $("terminal").hidden = false;
  $("quotes").innerHTML = state.stocks
    .map(
      (a, i) =>
        `<button data-index="${i}" aria-pressed="${index === i}"><span><svg viewBox="0 0 32 32" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linejoin="round" stroke-linecap="round"><path d="${icons[i]}"/></svg>${a.symbol}</span>${graph(a.line.slice(-21), false, color(a.price - a.base))}<b>${money(a.price)}</b>${delta(a)}</button>`,
    )
    .join("");
  $("issue").innerHTML =
    `<h2>${s.name} <small>${s.symbol}</small></h2><strong>${money(s.price)} <small>SB</small></strong> ${delta(s)}`;
  const end = state.dates.at(-1);
  const start = state.dates.findIndex(
    (d) => Date.parse(d) > Date.parse(end) - range * 86400000,
  );
  const values = s.line.slice(start);
  $("plot").onpointermove = (e) => {
    const rect = $("plot").getBoundingClientRect();
    const pos = Math.min(
      values.length - 1,
      Math.max(
        0,
        Math.round(
          ((((e.clientX - rect.left) / rect.width) * 732) / 660) *
            (values.length - 1),
        ),
      ),
    );
    $("plot").querySelector("small").textContent =
      state.dates[start + pos] + " · " + money(values[pos]) + " SB";
  };
  $("plot").onpointerleave = () => {
    $("plot").querySelector("small").textContent =
      state.dates[start] + " → " + end;
  };
  $("plot").innerHTML =
    graph(values, true, color(s.price - values[0])) +
    `<div class="row"><small>${state.dates[start]} → ${end}</small><small>${values.length} closes · SB</small></div>`;
  const reveal = $("news").querySelector("details")?.open;
  $("news").innerHTML =
    `<details><summary><b>REAL CLOSES</b> Reveal the company behind ${s.symbol}</summary>${s.source[1]} · TWSE ${s.source[0]} · scaled to SB</details><small>Change since previous close · Game trades use the order book</small>`;
  $("news").querySelector("details").open = !!reveal;
  const bid = s.buy[0],
    ask = s.sell[0];
  $("spread").textContent =
    bid && ask
      ? "Spread " + money(ask.price - bid.price) + " SB"
      : "Awaiting quotes";
  $("book").innerHTML = ["buy", "sell"]
    .map(
      (k) =>
        `<div class="${k}"><div class="level"><small>Order</small><small>Qty</small><small>${k === "buy" ? "Bid" : "Ask"}</small></div>` +
        s[k]
          .slice(0, 5)
          .map(
            (o) =>
              `<button class="level" data-price="${o.price}" data-take="${k}" style="--depth:${Math.min(o.qty * 5, 100)}%"><small>${o.bot ? "E " : ""}#${o.id}</small><span>${o.qty}</span><b>${money(o.price)}</b></button>`,
          )
          .join("") +
        "</div>",
    )
    .join("");
  $("tape").innerHTML = s.prints
    .slice(0, 6)
    .map(
      (t) =>
        `<div class="row"><small>${clock(t.at)}</small><small>${t.elf ? "Elves" : "Player"}</small><span>${t.qty} ×</span><b class="${t.side === "buy" ? "up" : "down"}">${money(t.price)}</b></div>`,
    )
    .join("");
  if (!s.prints.length)
    $("tape").textContent =
      "No fills yet. Pick a price in the order book to start trading.";
  ticket(reset);
  portfolio();
  if (focus?.dataset.holding && !focus.isConnected) {
    document
      .querySelector(
        '[data-holding="' +
          focus.dataset.holding +
          '"][data-action="' +
          focus.dataset.action +
          '"]',
      )
      ?.focus({ preventScroll: true });
  } else if (focus && !focus.isConnected && focus.tagName === "BUTTON") {
    const key = ["index", "cancel", "tab", "price"].find(
      (k) => k in focus.dataset,
    );
    if (key)
      document
        .querySelector("[data-" + key + '="' + focus.dataset[key] + '"]')
        ?.focus({ preventScroll: true });
  }
}
function showReceipt(title, detail, pending) {
  const el = $("notice");
  el.innerHTML =
    '<strong></strong><div></div><a href="#portfolio">' +
    (pending ? "View open orders" : "View my stocks") +
    '</a> · <a href="/day/15/#books">Bank transactions ↗</a>';
  el.querySelector("strong").textContent = title;
  el.querySelector("div").textContent =
    detail + " Available balance " + money(state.free.cash) + " SB.";
}
let joined = false;
async function join() {
  const r = await fetch("/day/15/api/join", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{}",
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) throw Error("Could not open Santa’s Bank.");
  joined = true;
}
async function send(action = "view", extra = {}) {
  if (writing || (reading && action === "view")) return;
  reading = action === "view";
  const write = action !== "view",
    request = ++serial;
  writing = write;
  $("submit").disabled = write;
  $("holding-confirm").disabled =
    write ||
    (!!holding &&
      holding.side === "sell" &&
      !state.free.shares[holding.symbol]);
  $("holding-close").disabled = write;
  if (write) $("notice").textContent = "Sending…";
  try {
    if (!joined)
      await (navigator.locks
        ? navigator.locks.request("santa-wallet", join)
        : join());
    const res = await fetch("/day/29/api/market", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        action,
        rev: state?.rev,
        day: state?.day,
        version: state?.version,
        ...extra,
      }),
      signal: AbortSignal.timeout(8000),
    });
    const next = await res.json();
    if (request !== serial) return;
    if (res.status === 401) joined = false;
    if (!res.ok) throw Error(next.message || "Market busy. Refreshing…");
    const asOf = (next.unchanged ? state : next).dates.at(-1);
    $("status").textContent =
      "● Santa’s Bank connected · Game orders open · TWSE closes through " +
      asOf +
      (Date.now() - Date.parse(asOf) > 4 * 86400000 ? " · Delayed data" : "");
    $("valuation").textContent =
      "Last checked " +
      new Date().toLocaleTimeString() +
      " · Every 10s while visible · Gain / loss compares the latest trade or close with your average cost.";
    if (next.unchanged) return;
    const reset = !state || state.day !== next.day;
    if (reset) $("notice").textContent = "";
    const prior = state;
    state = next;
    render(reset);
    if (!prior && location.hash === "#portfolio")
      $("portfolio").scrollIntoView();
    const r = state.receipt;
    if (r) {
      const order = prior.open.find((o) => o.id === r.id);
      const filled = r.fills?.reduce((n, t) => n + t.qty, 0) || 0;
      const amount = r.fills?.reduce((n, t) => n + t.price * t.qty, 0) || 0;
      let title, detail;
      if (r.canceled) {
        title = "Order #" + r.id + " canceled";
        detail =
          order?.side === "buy"
            ? money(order.price * r.canceled) +
              " SB released back to Santa’s Bank."
            : shareCount(r.canceled) + " available to sell again.";
      } else {
        title = filled
          ? (extra.side === "buy" ? "Bought " : "Sold ") +
            filled +
            (r.remaining ? " of " + extra.qty : "") +
            " " +
            extra.symbol +
            " for " +
            money(amount) +
            " SB"
          : "Order #" + r.id + " waiting for a match";
        detail = filled
          ? r.remaining
            ? "Partially filled. "
            : "Fully filled. "
          : "No shares traded yet. ";
        if (r.remaining)
          detail +=
            r.remaining +
            " waiting at " +
            money(extra.price) +
            " SB. " +
            (extra.side === "buy"
              ? money(extra.price * r.remaining) + " SB reserved."
              : shareCount(r.remaining) + " reserved.");
        else
          detail +=
            "You now own " +
            next.shares[extra.symbol] +
            " " +
            extra.symbol +
            ".";
      }
      if (holding) {
        holding = null;
        $("holding-ticket").hidden = true;
      }
      tab = r.remaining && !filled ? 1 : 0;
      portfolio();
      showReceipt(title, detail, r.remaining);
      $("notice").scrollIntoView({ block: "nearest" });
    } else if (
      prior &&
      prior.history[0]?.taker !== next.history[0]?.taker &&
      next.history.length
    ) {
      const t = next.history[0];
      showReceipt(
        "New fill · " + t.symbol,
        (t.side === "buy" ? "Bought " : "Sold ") +
          t.qty +
          " at " +
          money(t.price) +
          " SB. See My trades for details.",
      );
    } else if (prior && prior.open.length !== next.open.length)
      $("notice").textContent = "";
  } catch (e) {
    if (request === serial) {
      $("valuation").textContent = "Updates paused · Showing last known prices";
      $("status").textContent = "Refreshing market · " + e.message;
      if (write) {
        $("notice").textContent = e.message;
        $("notice").scrollIntoView({ block: "nearest" });
      }
    }
  } finally {
    if (request === serial) {
      writing = false;
      reading = false;
      $("submit").disabled = false;
      $("holding-close").disabled = false;
      holdingSummary();
    }
  }
}
$("help").onclick = () => document.querySelector("dialog").showModal();
$("ticket").oninput = ({ target }) => {
  if (target.id === "price") target.dataset.manual = "yes";
  ticket(false, target.id === "qty");
};
$("ticket").onsubmit = (e) => {
  e.preventDefault();
  if (writing) return;
  closeHolding();
  send("place", {
    symbol: stock().symbol,
    side,
    qty: Number($("qty").value),
    price: Math.round(Number($("price").value) * 100),
  });
};
$("terminal").onclick = (e) => {
  const b = e.target.closest("button");
  if (!b || writing) return;
  const d = b.dataset;
  if (d.holding) {
    openHolding(d.holding, d.action);
    return;
  }
  if (d.index !== undefined || d.side || d.take || d.tab || d.cancel)
    closeHolding();
  if (d.index !== undefined) {
    const jump = b.closest("#details");
    index = Number(d.index);
    render(true);
    if (jump) $("quotes").scrollIntoView();
  }
  if (d.side) {
    side = d.side;
    ticket(true);
  }
  if (d.take) {
    side = d.take === "buy" ? "sell" : "buy";
    $("price").dataset.manual = "yes";
    $("price").value = (d.price / 100).toFixed(2);
    ticket();
    $("qty").focus();
  }
  if (d.tab) {
    tab = Number(d.tab);
    portfolio();
  }
  if (d.cancel) send("cancel", { order: Number(d.cancel) });
  if (d.count) {
    range = Number(d.count);
    $("range")
      .querySelectorAll("button")
      .forEach((x) => x.setAttribute("aria-pressed", x === b));
    render();
  }
};
send();
setInterval(() => {
  if (!document.hidden) send();
}, 10000);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) send();
});
