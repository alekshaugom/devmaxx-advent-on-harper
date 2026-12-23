function showCredit(w) {
  const el = document.getElementById("latestCredit");
  if (!el) return;
  const entry = w.ledger?.findLast((j) => j.kind === "game" || j.kind === "village");
  if (entry?.kind === "village") {
    el.hidden = false;
    el.textContent = "North Pole Live · " + entry.name + " · +" + money(entry.lastCredit ?? entry.amount);
    return;
  }
  let points = entry?.lastCredit;
  try {
    const last = JSON.parse(localStorage.getItem("santa.lastCredit") || "null");
    if (
      last &&
      entry &&
      last.at === entry.at &&
      last.total === entry.amount &&
      Number.isSafeInteger(last.amount) &&
      last.amount > 0 &&
      last.amount <= entry.amount
    )
      points = last.amount;
  } catch {}
  el.hidden = !entry;
  if (!entry) return;
  const when = new Date(entry.at).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
  el.textContent = points
    ? "Last credit · " +
      points.toLocaleString("en-US") +
      " pts → +" +
      (points / 100).toFixed(2) +
      " SB · " +
      when
    : "Chimney Drop total · +" +
      (entry.amount / 100).toFixed(2) +
      " SB · Updated " +
      when;
}
const $ = (id) => document.getElementById(id),
  money = (c) => (c / 100).toFixed(2) + " SB",
  ms = (t) => t.toFixed(2) + " ms";
let state,
  busy = false,
  cart = [],
  pending = null,
  tracking = false;
let filter = "all";
const times = [];
document.querySelector(".filters").onclick = (e) => {
  if (!e.target.dataset.filter) return;
  filter = e.target.dataset.filter;
  document
    .querySelectorAll("[data-filter]")
    .forEach((b) => b.setAttribute("aria-pressed", String(b === e.target)));
  if (state) render();
};
try {
  const saved = JSON.parse(sessionStorage.holiday || "{}");
  cart = saved.cart || [];
  pending = saved.pending || null;
} catch {}
function save() {
  try {
    sessionStorage.holiday = JSON.stringify({ cart, pending });
  } catch {}
}
async function api(path, body) {
  const r = await fetch(path, {
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
    ...(body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  const data = await r.json();
  if (!r.ok)
    throw Object.assign(
      Error(data.message || data.title || "Please try again."),
      { status: r.status },
    );
  return data;
}
function render() {
  showCredit(state);
  const products = state.products;
  const remaining =
    state.balance -
    cart.reduce((sum, id) => sum + products.find((p) => p.id === id).price, 0);
  const list = products
    .filter(
      (p) =>
        filter === "all" ||
        (p.available > cart.filter((id) => id === p.id).length &&
          (filter === "stock" || p.price <= remaining)),
    )
    .filter((p) =>
      (p.name + " " + p.stall)
        .toLowerCase()
        .includes($("search").value.toLowerCase()),
    );
  const focused = document.activeElement?.dataset?.add;
  $("products").innerHTML =
    list
      .map(
        (p) =>
          `<article id="gift-${p.id}"><svg aria-hidden="true"><use href="#art-${p.icon}"/></svg><small>${p.available} LEFT</small><h3>${p.name}</h3><p>${p.description}</p><div class="line"><b>${money(p.price)}</b><button aria-label="Add ${p.name}" data-add="${p.id}" ${busy || pending || cart.length >= 12 || cart.filter((x) => x === p.id).length >= p.available ? "disabled" : ""}>${!p.available ? "Sold out" : cart.includes(p.id) ? cart.filter((id) => id === p.id).length + " in bag +" : "Add +"}</button></div></article>`,
      )
      .join("") || "No gifts found.";
  if (focused)
    Array.from(document.querySelectorAll("[data-add]"))
      .find((b) => b.dataset.add === focused)
      ?.focus({ preventScroll: true });
  let total = 0;
  $("items").innerHTML =
    products
      .map((p) => {
        const n = cart.filter((x) => x === p.id).length;
        if (!n) return "";
        total += n * p.price;
        return `<div class="line"><span>${n} × ${p.name}</span>${money(n * p.price)} <button aria-label="Remove one ${p.name}" data-remove="${p.id}" ${busy || pending ? "disabled" : ""}>−</button></div>`;
      })
      .join("") || "Choose a gift to get started.";
  $("funds").textContent = money(state.balance);
  const gap = Math.max(0, -remaining);
  const points = gap.toLocaleString("en-US");
  $("after").textContent = !cart.length
    ? "100 points = 1 Santa Buck"
    : gap
      ? money(gap) + " short"
      : money(remaining) + " left after checkout";
  $("gap").hidden = !gap || !!pending;
  $("gap").textContent = "Play for " + points + " more points →";
  $("gap").href = $("play").href = "/day/19/" + (gap ? "?goal=" + gap : "");
  $("mobileBag").hidden = !cart.length;
  $("mobileBag").textContent =
    "View bag (" + cart.length + ") · " + money(total);
  $("balance").textContent =
    money(state.balance) + " · Bag (" + cart.length + ")";
  $("total").textContent = money(total);
  $("buy").disabled =
    busy || !cart.length || (!pending && total > state.balance);
  $("buy").textContent = busy
    ? "Checking out…"
    : pending
      ? "Recover order"
      : total > state.balance
        ? "Earn " + money(total - state.balance) + " more"
        : "Place order";
  $("wrap").disabled = $("route").disabled = !!pending || busy;
}
$("products").onclick = (e) => {
  const id = e.target.dataset.add;
  if (id && !busy && !pending) {
    cart.push(id);
    $("announce").textContent =
      state.products.find((p) => p.id === id).name +
      " added. " +
      cart.length +
      " in bag.";
    save();
    render();
  }
};
$("items").onclick = (e) => {
  const id = e.target.dataset.remove;
  if (id && !busy && !pending) {
    cart.splice(cart.indexOf(id), 1);
    save();
    render();
  }
};
$("search").oninput = () => state && render();
function receipt(r, elapsed) {
  const t = r.timing;
  const line = (label, value) =>
    `<div class="line">${label}<strong>${value}</strong></div>`;
  $("receipt").innerHTML =
    `<small>YOUR RECEIPT</small><p>${r.number} · ${r.route}</p>${r.lines.map((l) => line(l.name, money(l.price))).join("")}${line("Paid", money(r.total))}` +
    (r.replayed
      ? "Recovered original receipt. No new charge."
      : `<div class="timings" aria-hidden="true">${[t.wallet, t.inventory, t.payment, Math.max(0, r.serverMs - t.wallet - t.inventory - t.payment)].map((v) => `<span style="flex:${v}"></span>`).join("")}</div>` +
        line("Wallet lock", ms(t.wallet)) +
        line("Inventory", ms(t.inventory)) +
        line("Payment & ledger", ms(t.payment)) +
        line(
          "Save & commit",
          ms(Math.max(0, r.serverMs - t.wallet - t.inventory - t.payment)),
        ) +
        line("Server total", ms(r.serverMs))) +
    line("Round trip", ms(elapsed)) +
    (tracking
      ? `<a href="/day/24/#${r.number}">Track this package →</a>`
      : "<p>Tracking opens December 24. Come back in this browser.</p>");
  if (!r.replayed) {
    times.push(r.serverMs);
    times.sort((a, b) => a - b);
    const q = (p) => ms(times[Math.ceil(times.length * p) - 1]);
    $("stats").textContent =
      times.length + " orders · median " + q(0.5) + " · p95 " + q(0.95);
  }
}
$("buy").onclick = async () => {
  if (busy) return;
  busy = true;
  pending ??= {
    items: cart.slice(),
    key: crypto.randomUUID(),
    wrap: $("wrap").checked,
    route: $("route").value,
  };
  save();
  render();
  $("status").textContent = "";
  $("receipt").replaceChildren();
  const start = performance.now();
  try {
    const result = await api("/day/23/api/checkout", pending);
    cart = [];
    pending = null;
    save();
    $("status").textContent = "Order confirmed!";
    receipt(result, performance.now() - start);
    $("receipt").scrollIntoView({ block: "nearest" });
  } catch (e) {
    if ([400, 409].includes(e.status)) {
      pending = null;
      save();
      $("status").textContent = e.message;
    } else
      $("status").textContent =
        "Order unconfirmed. Recover it with the same receipt key.";
  } finally {
    try {
      state = await api("/day/15/api/state");
    } catch {
      $("status").textContent += " Reload for your current balance.";
    }
    busy = false;
    render();
  }
};
async function refresh() {
  if (busy || document.hidden) return;
  const before = state;
  try {
    const next = await api("/day/15/api/state");
    if (
      !busy &&
      before === state &&
      (next.revision > state.revision ||
        JSON.stringify(next.products) !== JSON.stringify(state.products))
    ) {
      state = next;
      render();
    }
  } catch {}
}
async function openShop() {
  try {
    state = await api("/day/15/api/join", {});
    cart = Array.isArray(cart)
      ? cart
          .filter((id) => state.products.some((p) => p.id === id))
          .slice(0, 12)
      : [];
    if (pending) {
      $("route").value = pending.route;
      $("wrap").checked = pending.wrap;
    }
    render();
    const featured = state.products.find(p=>location.hash==="#gift-"+p.id);
    if (featured) $("gift-"+featured.id)?.scrollIntoView({block:"center"});
    setInterval(refresh, 10000);
  } catch {
    $("products").textContent = "The store couldn’t open. Reload to try again.";
    $("funds").textContent = "Unavailable";
    $("balance").textContent = "Wallet unavailable";
  }
}
tracking = true;
$("track").hidden = false;
if (navigator.locks) navigator.locks.request("santa-wallet", openShop);
else openShop();
