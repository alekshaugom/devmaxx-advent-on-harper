const $ = (selector) => document.querySelector(selector);
const grid = $("#days");
let days = [],
  filter = "all";
const available = (day) => day.status === "published" || day.preview === true;

function element(tag, text, className) {
  const el = document.createElement(tag);
  el.textContent = text;
  if (className) el.className = className;
  return el;
}
function render() {
  grid.replaceChildren();
  $(".weekdays").hidden = filter !== "all";
  if (filter === "all") {
    const blank = element("div", "DECEMBER", "blank");
    blank.setAttribute("aria-hidden", "true");
    grid.append(blank); // December 1, 2026 falls on Tuesday in the Monday-first grid.
  }
  for (const day of days.filter((day) => filter === "all" || available(day))) {
    const live = available(day);
    const tile = element(
      live ? "a" : "article",
      "",
      "day" + (live ? " live-day" : ""),
    );
    if (live) {
      tile.href = `/day/${day.day}/`;
      tile.setAttribute(
        "aria-label",
        `Day ${day.day}: ${day.title} — ${day.preview ? "open the local preview" : "try the live build"}`,
      );
    }
    const top = element("div", "", "day-top");
    top.append(
      element("span", String(day.day).padStart(2, "0"), "day-num"),
      element(
        "span",
        day.preview
          ? "Local preview"
          : live
            ? "Live"
            : day.opensAt
              ? "Scheduled"
              : "Planned",
        "day-state",
      ),
    );
    const art = document.createElement("img");
    art.className = "day-sketch";
    art.src = `/assets/days/day-${String(day.day).padStart(2, "0")}.svg`;
    art.alt = "";
    art.setAttribute("aria-hidden", "true");
    art.width = 100;
    art.height = 80;
    art.loading = "lazy";
    tile.append(
      top,
      element("h3", day.title),
      art,
      element(
        "span",
        day.preview
          ? "Preview the build"
          : live
            ? "Explore the build"
            : day.opensAt
              ? "Opens Dec " + day.day + " · 12 am MST"
              : "Coming to the collection",
        "day-bottom",
      ),
    );
    grid.append(tile);
  }
}
for (const button of document.querySelectorAll("[data-filter]"))
  button.addEventListener("click", () => {
    filter = button.dataset.filter;
    for (const other of document.querySelectorAll("[data-filter]"))
      other.setAttribute("aria-pressed", String(other === button));
    render();
  });
let timer;
const note = $(".calendar-note").textContent,
  collection = $(".collection-note").textContent;
async function refreshCalendar() {
  clearTimeout(timer);
  try {
    const response = await fetch("/days.json", { cache: "no-store" });
    if (!response.ok) throw Error("Calendar unavailable");
    const data = await response.json();
    const refreshAfter = Number(response.headers.get("X-Advent-Refresh-Ms"));
    if (
      !Array.isArray(data) ||
      data.length !== 31 ||
      data.some(
        (day, index) =>
          day.day !== index + 1 ||
          typeof day.title !== "string" ||
          !["planned", "published"].includes(day.status),
      )
    )
      throw Error("Invalid calendar");
    if (refreshAfter > 0)
      timer = setTimeout(
        refreshCalendar,
        Math.min(refreshAfter + 100, 86400000),
      );
    $("#calendar-error").hidden = true;
    if (JSON.stringify(days) === JSON.stringify(data)) return;
    days = data;
    $(".calendar-note").textContent = note;
    $(".collection-note").textContent = collection;
    $("[data-filter=live]").firstChild.textContent = "Live builds ";
    $(".feature").hidden = $("#latest-cta").hidden = false;
    const liveDays = days.filter(available);
    const previewCount = days.filter((day) => day.preview === true).length;
    if (previewCount) {
      $("[data-filter=live]").firstChild.textContent = "Available builds ";
      $(".calendar-note").textContent =
        `${previewCount} local preview · not published on the live site`;
      $(".collection-note").textContent =
        "Live builds and local previews are clickable. Planned themes are still to come.";
    }
    $("#live-count").textContent = String(liveDays.length).padStart(2, "0");
    $("#filter-count").textContent = liveDays.length;
    $("#tree-built").textContent =
      `${String(liveDays.length).padStart(2, "0")} / ${previewCount ? "AVAILABLE" : "ONLINE"}`;
    $("#tree-remaining").textContent =
      `${days.length - liveDays.length} / TO BUILD`;
    $("#progress").textContent =
      `/ ${days.length} builds ${previewCount ? "available locally" : "live"}`;
    const track = $(".progress-track");
    track.replaceChildren();
    track.setAttribute(
      "aria-label",
      `${liveDays.length} of ${days.length} builds ${previewCount ? "available locally" : "live"}`,
    );
    for (const day of days) {
      const segment = document.createElement("i");
      if (available(day)) segment.className = "built";
      track.append(segment);
    }
    const latest = liveDays.at(-1);
    if (latest) {
      $(".feature-top .live").textContent = latest.preview
        ? "LOCAL PREVIEW"
        : "LIVE";
      $("#latest-cta").href = `/day/${latest.day}/`;
      $("#latest-cta").replaceChildren(
        document.createTextNode(`Try Day ${latest.day} `),
      );
      $("#feature-day").textContent = String(latest.day).padStart(2, "0");
      $("#feature-link").href = `/day/${latest.day}/`;
      if (latest.day !== 1) {
        $("#feature-title").textContent = latest.title;
        $("#feature-description").textContent =
          latest.summary ||
          "Explore the latest working build in the collection.";
        $("#feature-label").replaceChildren(
          document.createTextNode(`Open Day ${latest.day} `),
        );
        $(".tags").replaceChildren(
          ...(latest.capabilities || []).map((value) => element("span", value)),
        );
      }
    } else {
      $(".feature").hidden = true;
      $("#latest-cta").hidden = true;
    }
    render();
  } catch {
    if (!days.length) {
      $("#calendar-error").hidden = false;
      $("#progress").textContent = "Calendar unavailable";
    }
    timer = setTimeout(refreshCalendar, 30000);
  }
}
refreshCalendar();
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) refreshCalendar();
});
