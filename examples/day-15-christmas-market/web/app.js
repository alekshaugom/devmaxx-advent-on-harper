function showCredit(w) {
  const el = document.getElementById("latestCredit");
  if (!el) return;
  const entry = w.ledger?.findLast((j) => j.kind === "game" || j.kind === "village");
  if (entry?.kind === "village") {
    el.hidden = false;
    el.textContent = "North Pole Live · " + entry.name + " · +" + money(entry.lastCredit ?? entry.amount) + " SB";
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
const $ = (id) => document.getElementById(id);
const esc = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const money = (cents) =>
  (cents / 100).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const art = (icon) =>
  `<svg aria-hidden="true" viewBox="0 0 160 130"><use href="#art-${esc(icon)}"></use></svg>`;
let state,
  busy = false,
  timer,
  orderSignature = "",
  ledgerRevision = -1,
  clockOffset = 0;
let pending = [];
try {
  pending = JSON.parse(localStorage.getItem("christmas-pending") || "[]");
  if (!Array.isArray(pending) || pending.length > 10) pending = [];
} catch {
  pending = [];
}
function savePending() {
  try {
    localStorage.setItem("christmas-pending", JSON.stringify(pending));
  } catch {}
  $("recover").hidden = !pending.length;
}
function remember(input) {
  if (!pending.some((p) => p.key === input.key)) pending.push(input);
  savePending();
}
function forget(key) {
  pending = pending.filter((p) => p.key !== key);
  savePending();
}
async function api(path, input, signal) {
  const response = await fetch("/day/15/api/" + path, {
    method: input ? "POST" : "GET",
    credentials: "same-origin",
    headers: input ? { "Content-Type": "application/json" } : {},
    ...(input ? { body: JSON.stringify(input) } : {}),
    signal: signal || AbortSignal.timeout(12000),
  });
  const data = await response.json();
  if (!response.ok)
    throw Object.assign(
      new Error(
        data.title || data.message || "The bank is busy. Try again shortly.",
      ),
      { status: response.status },
    );
  return data;
}
async function command(input, signal) {
  remember(input);
  try {
    const result = await api("action", input, signal);
    forget(input.key);
    return result;
  } catch (error) {
    if ([400, 401, 403, 404, 409, 429].includes(error.status))
      forget(input.key);
    throw error;
  }
}
function toast(message) {
  clearTimeout(timer);
  $("toast").textContent = message;
  $("toast").hidden = false;
  timer = setTimeout(() => ($("toast").hidden = true), 5000);
}
function showError(error) {
  $("error").hidden = false;
  $("error").textContent = error.message;
}
function controls() {
  document
    .querySelectorAll("[data-attack],#recover")
    .forEach((b) => (b.disabled = busy || !state));
  document
    .querySelectorAll("[data-refund]")
    .forEach((b) => (b.disabled = busy));
}
function render(data) {
  if (state && data.revision < state.revision) return;
  state = data;
  showCredit(data);

  clockOffset = data.serverTime - Date.now();
  $("error").hidden = true;
  $("balance").innerHTML = `${money(data.balance)} <small>SB</small>`;
  const active = data.orders.filter((o) => !o.refundedAt);
  $("earned").textContent =
    money(
      data.ledger
        .filter((j) => j.kind === "game" || j.kind === "village")
        .reduce((total, j) => total + j.amount, 0),
    ) + " SB";
  $("spent").textContent =
    money(active.reduce((sum, o) => sum + o.price, 0) + data.ledger.reduce((sum,j)=>sum+((j.kind==='lodge'||j.kind==='commons')?j.amount:j.kind==='lodgeRefund'?-j.amount:0),0)) + " SB";
  $("sack-count").textContent = active.length;
  if (!$("target").options.length)
    $("target").innerHTML = data.products
      .map(
        (p) =>
          `<option value="${esc(p.id)}"${p.id === "mittens" ? " selected" : ""}>${esc(p.name)} · ${money(p.price)} SB</option>`,
      )
      .join("");
  const ordersKey = JSON.stringify(data.orders);
  if (ordersKey !== orderSignature) {
    orderSignature = ordersKey;
    $("orders").innerHTML = active.length
      ? [...active]
          .reverse()
          .map((o) => {
            const p = data.products.find((p) => p.id === o.product);
            return `<article class="order">${art(p.icon)}<div><strong>${esc(p.name)}</strong><small>${money(o.price)} SB · ${esc(o.id.slice(0, 8))}</small></div><button data-refund="${esc(o.id)}" aria-label="Refund ${esc(p.name)}">Refund ${money(o.price)} SB</button></article>`;
          })
          .join("")
      : '<p class="empty">No gifts to return. Paid gifts from Santa &amp; Co. and payment challenges appear here.</p>';
  }
  if (data.revision !== ledgerRevision) {
    ledgerRevision = data.revision;
    const rows=data.statement??[...data.ledger].reverse().map(j=>{
      const labels={exchange:"Exchange · prior net balance",commons:"North Pole Commons",lodge:"North Pole Lodge",lodgeRefund:"Lodge refund",game:"Chimney Drop earnings",welcome:"Santa’s welcome gift",purchased:"Gift purchased",refunded:"Gift returned"}
      return {at:j.at,label:labels[j.kind]||"Payment",delta:j.entries.find(e=>e.account==="wallet").delta}
    })
    $("ledger").innerHTML=rows.slice(0,64).map(r=>movementRow(r,false)).join("")
  }
  const good =
    data.audit.balanced && data.audit.walletMatches && data.audit.giftsMatch;
  $("audit").textContent = good ? "The books balance" : "Ledger mismatch";
  $("audit").classList.toggle("failed", !good);
  countdown();
  controls();
  savePending();
}
function countdown() {
  if (!state) return;
  const total = Math.max(
    0,
    Math.ceil((state.nextRestock - Date.now() - clockOffset) / 1000),
  );
  $("restock").textContent =
    `${String(Math.floor(total / 3600)).padStart(2, "0")}h ${String(Math.floor((total % 3600) / 60)).padStart(2, "0")}m ${String(total % 60).padStart(2, "0")}s`;
}
async function refresh() {
  render(await api("state"));
}
const buy = (product) => ({ action: "buy", product, key: crypto.randomUUID() });
const refund = (order) => ({
  action: "refund",
  order,
  key: crypto.randomUUID(),
});
async function exclusive(fn) {
  if (busy || !state) return;
  busy = true;
  controls();
  try {
    await fn();
  } catch (error) {
    showError(error);
    toast(error.message);
  } finally {
    try {
      await refresh();
    } catch (error) {
      showError(error);
    }
    busy = false;
    controls();
  }
}
function report(title, detail, results = []) {
  $("report").innerHTML =
    `<span class="report-icon">⌁</span><div><strong>${esc(title)}</strong><p>${esc(detail)}</p></div>`;
  $("request-details").hidden = !results.length;
  $("request-results").innerHTML = results
    .map(
      (r, i) =>
        `<div class="result-row"><span>REQUEST ${String(i + 1).padStart(2, "0")}</span><span>${r.status === "fulfilled" ? `${esc(r.value.outcome)}${r.value.replayed ? " · receipt replayed" : ""}` : `Unconfirmed · ${esc(r.reason.message)}`}</span></div>`,
    )
    .join("");
}
$("orders").addEventListener("click", (event) => {
  const button = event.target.closest("[data-refund]");
  if (!button) return;
  exclusive(async () => {
    const result = await command(refund(button.dataset.refund));
    toast(result.message);
  });
});
document.querySelectorAll("[data-attack]").forEach((button) =>
  button.addEventListener("click", () =>
    exclusive(async () => {
      if (pending.length) {
        report(
          "There’s an unfinished receipt.",
          "Recover the interrupted checkout before starting another trick.",
        );
        return;
      }
      const type = button.dataset.attack,
        product = $("target").value,
        latest = [...state.orders].reverse().find((o) => !o.refundedAt),
        before = state.balance;
      if (["refund", "race"].includes(type) && !latest) {
        report(
          "You need a paid purchase first.",
          "Mrs. Claus only refunds gifts you actually own. Buy one, then try again.",
        );
        return;
      }
      report(
        "The elves are checking the receipts…",
        "Real requests are in flight. Your wallet and the shelves will refresh when they finish.",
      );
      if (type === "lost") {
        const input = buy(product);
        let first;
        try {
          const result = await command(
            { ...input, slowReply: true },
            AbortSignal.timeout(400),
          );
          first = { status: "fulfilled", value: result };
        } catch (error) {
          first = { status: "rejected", reason: error };
        }
        report(
          "The reply disappeared.",
          "The payment outcome is unknown. Asking Harper again with the same checkout key…",
        );
        const recovered = await Promise.allSettled([command(input)]);
        await refresh();
        report(
          recovered[0].status === "fulfilled"
            ? "Mrs. Claus found your receipt."
            : "The receipt is still unconfirmed.",
          `The first response was interrupted on purpose. Wallet: ${money(before)} → ${money(state.balance)} SB. ${recovered[0].status === "fulfilled" ? "The retry used the original checkout key." : "Use Recover interrupted checkout to ask again safely."}`,
          [first, ...recovered],
        );
        return;
      }
      let inputs;
      if (type === "repeat") {
        const input = buy(product);
        inputs = Array.from({ length: 8 }, () => input);
      }
      if (type === "spend")
        inputs = Array.from({ length: 8 }, () => buy(product));
      if (type === "last")
        inputs = Array.from({ length: 8 }, () => buy("sleigh"));
      if (type === "refund")
        inputs = Array.from({ length: 8 }, () => refund(latest.id));
      if (type === "race")
        inputs = [
          buy(latest.product),
          refund(latest.id),
          refund(latest.id),
          buy(latest.product),
        ];
      const results = await Promise.allSettled(
        inputs.map((input) => command(input)),
      );
      await refresh();
      const committed = results.filter(
        (r) =>
          r.status === "fulfilled" &&
          !r.value.replayed &&
          ["purchased", "refunded"].includes(r.value.outcome),
      ).length;
      const unconfirmed = results.filter((r) => r.status === "rejected").length;
      const sound =
        state.audit.balanced &&
        state.audit.walletMatches &&
        state.audit.giftsMatch &&
        state.balance >= 0;
      report(
        sound && !unconfirmed
          ? "Nice try. Mrs. Claus keeps the receipt."
          : "Let’s check those receipts.",
        `${inputs.length} requests · ${committed} new money movement${committed === 1 ? "" : "s"} · wallet ${money(before)} → ${money(state.balance)} SB. ${sound ? "Your ledger balances and every owned gift is paid for." : "The ledger check needs attention."}${unconfirmed ? ` ${unconfirmed} replies need inspection; an error does not prove a rollback.` : ""}`,
        results,
      );
    }),
  ),
);
$("recover").addEventListener("click", () =>
  exclusive(async () => {
    const inputs = [...pending];
    const results = await Promise.allSettled(
      inputs.map((input) => command({ ...input, slowReply: false })),
    );
    report(
      "Receipt recovery finished.",
      pending.length
        ? "Some outcomes remain unknown. You can retry these same keys again."
        : "Every saved checkout key has an answer. No fresh checkout keys were created.",
      results,
    );
  }),
);
async function start() {
  try {
    render(await api("join", {}));
  } catch (error) {
    showError(error);
    $("orders").innerHTML =
      '<p class="loading">Reload to reconnect to Santa’s Bank.</p>';
  }
}
savePending();
controls();
if (navigator.locks) navigator.locks.request("santa-wallet", start);
else void start();
setInterval(countdown, 1000);
setInterval(() => {
  if (!busy && state && document.visibilityState === "visible")
    refresh().catch(showError);
}, 4000);

function movementRow(r,operator){
  const at=new Date(r.at)
  const signed=n=>n===0?"0.00 SB":(n>0?"+":"−")+money(Math.abs(n))+" SB"
  return `<tr><td>${at.toLocaleDateString("en-US",{month:"short",day:"numeric"})}<small>${at.toLocaleTimeString()}</small></td><td>${esc(r.label)}</td><td class="${r.delta>0?"credit":r.delta<0?"debit":""}">${signed(r.delta)}</td>${operator?"<td>"+signed(-r.delta)+" · "+esc(r.account)+"</td>":""}</tr>`
}
let operatorKey="", operatorRequest=0
async function loadOperations(){
  if($("operator").hidden||document.hidden)return
  const request=++operatorRequest
  try{
    const response=await fetch('/day/15/api/operations',{headers:operatorKey?{"x-bank-operator":operatorKey}:{},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(7000)})
    if(request!==operatorRequest)return
    if(response.status===403){
      $("operator-login").hidden=false
      $("operator-status").textContent="Operator access required."
      operatorKey=""
      $("all-transactions").replaceChildren()
      return
    }
    if(!response.ok)throw Error()
    const {rows}=await response.json()
    if(request!==operatorRequest)return
    $("operator-login").hidden=true
    $("all-transactions").innerHTML=rows.map(r=>movementRow(r,true)).join("")
    $("operator-status").textContent=(rows.length?rows.length+" recent movements":"No recent movements")+" · Updated "+new Date().toLocaleTimeString()
  }catch{
    if(request===operatorRequest)$("operator-status").textContent="Bank activity is unavailable. Your wallet is still accessible."
  }
}
function switchView(operator){
  $("personal").hidden=operator
  $("operator").hidden=!operator
  $("audit").hidden=operator
  $("operator-tab").setAttribute("aria-pressed",String(operator))
  $("personal-tab").setAttribute("aria-pressed",String(!operator))
  if(operator)void loadOperations()
  else{
    operatorRequest++
    operatorKey=""
    $("operator-key").value=""
    $("all-transactions").replaceChildren()
  }
}
$("personal-tab").onclick=()=>switchView(false)
$("operator-tab").onclick=()=>switchView(true)
$("operator-login").onsubmit=e=>{
  e.preventDefault()
  operatorKey=$("operator-key").value
  $("operator-key").value=""
  void loadOperations()
}
setInterval(()=>{if($("operator-login").hidden)void loadOperations()},10000)
fetch("/days.json").then(r=>r.json()).then(days=>{
  if(days.some(d=>d.day===29&&d.href))$("exchangeLink").hidden=false
}).catch(()=>{})
if(location.hash==="#stock-activity")location.replace("#books")
document.addEventListener("visibilitychange",()=>{
  if(!document.hidden&&state&&!busy){refresh().catch(showError);void loadOperations()}
})
