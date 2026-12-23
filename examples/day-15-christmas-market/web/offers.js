function landscape() {
  const trees = Array.from({ length: 44 }, (_, i) => {
    const x = i * 19,
      y = 156 + Math.sin(i * 0.35) * 19 + (i % 4) * 10,
      h = 17 + ((i * 47) % 56);
    return `<path transform="translate(${x} ${y}) scale(${h / 60})" fill="${i % 3 ? "#21594d" : "#32705f"}" d="M0-68 14-39H8l11 18h-7L25 0h-50l13-21h-7l11-18h-6Z"/>`;
  }).join("");
  return `<svg class="land" viewBox="0 0 820 230" aria-hidden="true"><circle cx="565" cy="72" r="41" fill="#f5d798"/><path fill="#548374" d="M0 182 197 65 287 123 443 52 549 100 690 25 835 117V230H0Z"/><path fill="#c2d6bc" d="M343 98 443 52 509 82 456 70 474 82 429 69ZM564 94 690 25 808 102 696 48 721 76 681 52Z"/><path fill="#396c5e" d="M0 135Q159 57 310 123T608 116T836 75V230H0Z"/>${trees}<path fill="#a3c1af" d="M0 163Q149 135 389 176T839 151V234H0Z"/><path fill="#e3e9d8" d="M0 167Q177 194 368 171T821 218V230H0Z"/><path fill="#639283" d="M820 151Q700 166 615 196T352 230H820Z"/><g transform="translate(500 143)"><path d="M0 32V8L21-12 42 8h33v24Z" fill="#ac4939"/><path d="m-7 12 28-30 30 30h-8L21-8 1 12Z" fill="#fffae6"/><path d="M25-14h34L82 9H46Z" fill="#d7e3d6"/><path d="M51-14v-11h7v19" fill="#994635"/><path d="M9 11h8v9H9zm16 0h8v9h-8zm23 5h7v7h-7zm13 0h7v7h-7z" fill="#ffdb70"/></g>${Array.from({ length: 79 }, (_, i) => `<circle cx="${(i * 173) % 810}" cy="${(i * 127 + i * i) % 143}" r="${i % 4 === 0 ? 1.8 : 0.85}" fill="#fff7d9"/>`).join("")}</svg>`;
}
// Prices and statement deltas use the same integer cents as the bank.
export function wishProgress(balance, price) {
  const gap = Math.max(0, price - balance);
  return {
    gap,
    points: gap,
    actions: Math.ceil(gap / 200),
    percent: Math.min(100, (100 * balance) / price),
  };
}
const wishKey = "santa.bank.wish",
  savedKey = "santa.bank.saved";
function read(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function remember(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* Private browsing can limit storage. */
  }
}

export function setupOffers({ money, esc, toast, switchView }) {
  const home = document.querySelector(".bank-home");
  const find = (s) => home.querySelector(s);
  const cards = [...home.querySelectorAll(".offer")];
  const saved = new Set(
    (read(savedKey) || "")
      .split(",")
      .filter((day) => cards.some((c) => c.dataset.day === day)),
  );
  const dialog = find("dialog"),
    sheet = find("#sheet");
  let wishes = [],
    selected = read(wishKey) || "train",
    balance,
    screen = "";
  const amount = (cents) => money(cents).replace(/\.00$/, "") + " SB";
  const arrow = find(".rate svg").outerHTML;
  find(".wallet").insertAdjacentHTML("afterbegin", landscape());
  function updateSaved() {
    for (const card of cards) {
      const on = saved.has(card.dataset.day);
      const mark = card.querySelector(".mark");
      mark.setAttribute("aria-pressed", String(on));
      mark.setAttribute(
        "aria-label",
        (on ? "Unsave " : "Save ") + card.querySelector("h3").textContent,
      );
    }
    find(".saved b").textContent = saved.size;
  }
  updateSaved();
  for (const card of cards)
    card.querySelector(".mark").onclick = () => {
      const day = card.dataset.day;
      if (saved.has(day)) saved.delete(day);
      else saved.add(day);
      remember(savedKey, [...saved].join(","));
      updateSaved();
      toast(
        saved.has(day) ? "Added to saved places" : "Removed from saved places",
      );
    };
  const filters = home.querySelectorAll("[data-filter]");
  for (const filter of filters)
    filter.onclick = () => {
      for (const el of filters)
        el.setAttribute("aria-pressed", String(el === filter));
      for (const card of cards)
        card.hidden =
          filter.dataset.filter !== "All" &&
          filter.dataset.filter !== card.dataset.type;
    };
  const link = (href, name, note = "", view = "") =>
    `<a class="menu" href="${href}" data-view="${view}"><span><strong>${esc(name)}</strong><small>${esc(note)}</small></span>${arrow}</a>`;
  function show(name, title, html) {
    screen = name;
    find("#sheet-title").textContent = title;
    sheet.innerHTML = html;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
  }
  home.addEventListener("click", (event) => {
    const a = event.target.closest("a");
    if (!a) return;
    if (a.dataset.view) switchView(a.dataset.view);
    if (dialog.open) dialog.close();
  });
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.close();
  });
  find("#account-menu").onclick = () =>
    show(
      "account",
      "My account",
      [
        link("#books", "My transactions", "All wallet activity", "personal"),
        link("#books", "Banking", "Earnings, purchases and refunds", "banking"),
        link("#books", "Stock transactions", "Trades and holds", "stock"),
        link("#books", "Stocks owned", "Your current positions", "owned"),
        link("/day/29/#portfolio", "My portfolio"),
        link("#sack", "Purchases & refunds"),
        link("/day/24/", "Track packages"),
        link("#mischief", "Payment challenges"),
        link(
          "#books",
          "Bank operator",
          "Public, read-only activity across all wallets",
          "operator",
        ),
      ].join(""),
    );
  find("#saved-menu").onclick = () =>
    show(
      "saved",
      "Saved places",
      cards
        .filter((c) => saved.has(c.dataset.day))
        .map((c) =>
          link(
            c.querySelector("a").getAttribute("href"),
            c.querySelector("h3").textContent,
            c.querySelector(".rate").textContent,
          ),
        )
        .join("") ||
        "<p>Use the bookmark on a place to save it on this browser.</p>",
    );
  function choose() {
    show(
      "choose",
      "Choose a wish",
      "<p>Track a goal without reserving any Santa Bucks.</p>" +
        wishes
          .map(
            (w) =>
              `<button class="menu" data-wish="${esc(w.id)}" aria-pressed="${w.id === selected}"><span><strong>${esc(w.name)}</strong><small>${esc(w.place)}</small></span>${amount(w.price)}</button>`,
          )
          .join(""),
    );
  }
  find("#change-wish").disabled = true;
  find("#change-wish").onclick = choose;
  sheet.onclick = (e) => {
    const option = e.target.closest("[data-wish]");
    if (!option) return;
    selected = option.dataset.wish;
    remember(wishKey, selected);
    drawWish();
    dialog.close();
  };
  function drawWish() {
    const w = wishes.find((x) => x.id === selected) || wishes[0];
    selected = w.id;
    const { gap, points, actions, percent } = wishProgress(balance, w.price);
    find("#wish-name").textContent = w.name;
    find("#wish-cost").textContent = gap
      ? money(balance).replace(/\.00$/, "") + " of " + amount(w.price)
      : "Price · " + amount(w.price);
    find("#remaining").textContent = gap
      ? amount(gap) + " to go"
      : "Within reach!";
    find(".bar i").style.width = percent + "%";
    find("#wish-plan span").textContent = gap
      ? "See how to get there"
      : "See my wish";
    find("#wish-plan").disabled = find("#change-wish").disabled = false;
    find("#wish-plan").onclick = () => {
      const earn = gap
        ? "<p>Earn " +
          amount(gap) +
          " more with either game, or mix the two.</p>" +
          link(
            "/day/19/",
            "Chimney Drop",
            "Score " +
              points.toLocaleString("en-US") +
              (points === 1 ? " point" : " points"),
          ) +
          link(
            "/day/27/",
            "North Pole Live",
            actions.toLocaleString("en-US") +
              " qualifying " +
              (actions === 1 ? "action" : "actions") +
              " at 2 SB each",
          )
        : "<p>Your balance covers this wish. Check availability before spending.</p>";
      show("plan", w.name, earn + link(w.url, w.place, amount(w.price)));
    };
    if (dialog.open && screen === "plan") find("#wish-plan").onclick();
  }
  return (data, rows) => {
    balance = data.balance;
    wishes = [
      ...data.products.map((p) => ({
        id: p.id,
        name: p.name,
        price: p.price,
        place: "Santa & Co." + (p.available ? "" : " · Sold out"),
        url: "/day/23/#gift-" + encodeURIComponent(p.id),
      })),
      {
        id: "suite",
        name: "Aurora Suite",
        price: 4500,
        place: "North Pole Lodge · One night",
        url: "/day/26/",
      },
      {
        id: "factory",
        name: "Toy factory",
        price: 6000,
        place: "North Pole Commons",
        url: "/day/28/",
      },
    ];
    drawWish();
    find("#recent-rows").innerHTML =
      rows
        .slice(0, 3)
        .map((r) => {
          const kind = r.delta > 0 ? "earn" : r.delta < 0 ? "spend" : "invest";
          return `<div class="row"><span>${find("." + kind + " .offer-label svg").outerHTML}${esc(r.label)}</span><b class="${r.delta > 0 ? "plus" : ""}">${r.delta > 0 ? "+" : r.delta < 0 ? "−" : ""}${amount(Math.abs(r.delta))}</b></div>`;
        })
        .join("") || "Your next transaction will appear here.";
  };
}
