import { renderEndpointMap } from "./endpoint-map.js";
let disposeEndpointMap;
import { riverMapLinks, riverMapView } from "./map-links.js";

const countryLabel = (row) =>
  row.countryCodes?.length > 1
    ? row.countryCodes
        .map((c) => ({ US: "United States", CA: "Canada", MX: "Mexico" })[c])
        .join(" / ")
    : row.country;
const locationLabel = countryLabel;
const $ = (id) => document.getElementById(id);
const number = (n) => n.toLocaleString("en-US");
const inputs = {
  river: $("river-query"),
};
const state = {
  offset: 0,
  ready: false,
  selected: null,
};
const cache = new Map(),
  channels = {},
  stats = { inputs: 0, requests: 0, cache: 0 };
const lists = {};
function text(tag, value, cls) {
  const el = document.createElement(tag);
  el.textContent = value;
  if (cls) el.className = cls;
  return el;
}
function notice(message, error = false) {
  $("notice").textContent = message;
  $("notice").classList.toggle("error", error);
}
function counters() {
  for (const key of ["inputs", "requests", "cache"])
    $("stat-" + key).textContent = number(stats[key]);
}
function close(kind) {
  const list = $(kind + "-options");
  list.hidden = true;
  inputs[kind].setAttribute("aria-expanded", "false");
  inputs[kind].removeAttribute("aria-activedescendant");
}
function invalidate(kind) {
  const c = (channels[kind] ||= { seq: 0 });
  c.seq++;
  clearTimeout(c.timer);
  c.controller?.abort();
  return c;
}
async function request(kind, payload, seq) {
  const channel = channels[kind];
  const key = JSON.stringify(payload);
  const saved = cache.get(key);
  if ($("cache").checked && saved && Date.now() - saved.at < 120000) {
    stats.cache++;
    counters();
    $("request-note").textContent =
      "Reused an answer from this browser. No new search request was sent.";
    return saved.data;
  }
  channel.controller = new AbortController();
  stats.requests++;
  counters();
  const start = performance.now();
  const response = await fetch("/day/10/api/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: channel.controller.signal,
  });
  const data = await response.json();
  if (!response.ok)
    throw Error(
      response.status === 429
        ? "Search is taking a short breather. Please wait a minute and try again."
        : data.title ||
            data.message ||
            "Search is temporarily unavailable. Please try again.",
    );
  if (seq !== channel.seq) return null;
  $("stat-lookup").textContent = data.lookupMs + " ms";
  $("stat-roundtrip").textContent =
    Math.round(performance.now() - start) + " ms";
  $("request-note").textContent =
    data.engine +
    " · server lookup excludes network time and the typing pause.";
  if ($("cache").checked) {
    cache.delete(key);
    cache.set(key, { at: Date.now(), data });
    if (cache.size > 60) cache.delete(cache.keys().next().value);
  }
  return data;
}
function options(kind, rows) {
  const box = $(kind + "-options");
  box.replaceChildren();
  lists[kind] = { rows, index: -1 };
  if (!rows.length)
    box.append(
      text(
        "p",
        "No matching " +
          (kind === "region"
            ? "regions"
            : kind === "country"
              ? "countries"
              : "rivers") +
          " in this pilot.",
        "no-options",
      ),
    );
  rows.forEach((row, i) => {
    const button = document.createElement("button");
    button.type = "button";
    button.id = kind + "-option-" + i;
    button.role = "option";
    button.setAttribute("aria-selected", "false");
    button.tabIndex = -1;
    button.append(
      text("span", row.displayName || row.name),
      text(
        "small",
        kind === "river"
          ? locationLabel(row)
          : kind === "country"
            ? number(row.count) + " river records"
            : row.country + " · " + number(row.count) + " records",
      ),
    );
    button.addEventListener("mousedown", (e) => e.preventDefault());
    button.addEventListener("click", () => choose(kind, row));
    box.append(button);
  });
  box.hidden = false;
  inputs[kind].setAttribute("aria-expanded", "true");
}
function choose(kind, row) {
  close(kind);
  invalidate(kind);
  showDetail(row);
  inputs.river.value = row.name;
}
function showDetail(row) {
  state.selected = row.id;
  $("detail-kind").textContent =
    row.records?.length > 1
      ? row.records.length + " MATCHING SOURCE RECORDS"
      : "RIVER / STREAM";
  $("detail-name").textContent = row.displayName || row.name;
  $("detail-location").textContent = locationLabel(row);
  const map = riverMapView(row);
  const mapHost = $("river-map");
  disposeEndpointMap?.();
  disposeEndpointMap = undefined;
  mapHost.replaceChildren();
  if (map?.endpoints) {
    disposeEndpointMap = renderEndpointMap(mapHost, map.endpoints);
    $("map-caption").textContent = map.caption;
  } else if (map) {
    const frame = document.createElement("iframe");
    frame.title = row.name + " — " + map.label;
    frame.src = map.url;
    frame.referrerPolicy = "no-referrer";
    mapHost.append(frame);
    $("map-caption").textContent = map.caption;
  } else {
    mapHost.append(
      text("p", "No usable map coordinates are available for this record."),
    );
    $("map-caption").textContent = "";
  }
  $("detail").scrollIntoView({ block: "nearest", behavior: "smooth" });
  const oldRecords = $("group-records");
  oldRecords?.remove();
  if (row.records?.length > 1) {
    const records = text("div", "", "group-records");
    records.id = "group-records";
    records.append(text("h4", "Channels, sections, and source records"));
    if (row.identityNote) records.append(text("p", row.identityNote));
    for (const record of row.records) {
      const link = text(
        "a",
        [record.role, record.name, record.country].filter(Boolean).join(" · "),
      );
      link.href = "https://www.geonames.org/" + encodeURIComponent(record.id);
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      records.append(link);
    }
    $("detail-endpoints").after(records);
  }
  const endpoint = row.endpoint || { status: "unavailable" };
  const panel = $("detail-endpoints");
  panel.replaceChildren(text("h4", "River extent"));
  const geometry = row.geometry || { status: "loading" };
  if (row.identityUnresolved)
    panel.append(
      text(
        "p",
        "River identity unresolved: a potentially related record could not be confidently grouped. It remains a separate search result.",
      ),
    );
  const identityReasons = {
    separate_mapped_paths:
      "The similarly named mapped paths are separated; no source establishes that they are sections of one river.",
    nearby_or_touching_paths_without_identity_proof:
      "Nearby or touching paths could be different tributaries; a shared river identity is not established.",
    missing_comparable_geometry:
      "Comparable national geometry is missing for a potential match.",
    channel_parent_not_verified:
      "The named channel cannot yet be linked confidently to a unique parent river.",
    no_nearby_mapped_parent:
      "No nearby mapped parent could be verified for this channel.",
    insufficient_identity_evidence:
      "Available source records do not establish a shared river identity.",
  };
  for (const reason of row.identityUnresolvedReasons || [])
    if (identityReasons[reason])
      panel.append(text("p", identityReasons[reason]));
  const reasons = {
    publication_source_unavailable: "No publishable national geometry is available for this record. Any reported endpoint coordinates are shown separately.",
    grouped_sections_extent_unresolved:
      "These records belong to the same river, but a combined upstream-to-mouth coordinate pair has not been verified.",
    identity_extent_conflict:
      "Grouped records disagree about the full river extent. No combined endpoints are asserted.",
    no_named_geometry_match:
      "No unique named geometry matches this record within 250 metres.",
    multiple_geometry_matches:
      "More than one mapped river could match this record.",
    geometry_spans_other_names:
      "The mapped path includes other river names or tributaries; its endpoints cannot safely represent this river.",
    disconnected_geometry: "The mapped river contains disconnected sections.",
    reported_extent_disagrees:
      "Mapped endpoints disagree with the reported source or mouth; the records may describe different river sections.",
    flow_direction_conflict:
      "The available sources disagree about flow direction.",
    flow_direction_unresolved:
      "The geometry does not establish a reliable upstream-to-downstream direction.",
    coincident_geometry_ends: "The mapped endpoints coincide.",
    national_named_network_unmatched:
      "No unique named national watercourse matches this directory record. The coarser named Mexican layer omits many small streams; separate map labels do not establish a river’s full boundaries.",
    national_mouth_unverified:
      "Mapped geometry is available, but the river mouth has not been sufficiently established. An approximate upstream point cannot resolve an uncertain mouth.",
    national_direction_unknown:
      "The national network does not establish direction for every primary segment.",
    national_boundary_gap:
      "A downstream connection is missing between national network sections.",
    multiple_primary_heads_or_outlets:
      "The named network has competing starts or outlets; a single river extent has not been established.",
    disconnected_or_cyclic_network:
      "The named network has disconnected sections or a cycle.",
    no_primary_named_channel:
      "The source identifies only secondary channels for this name.",
    national_cross_border_extent:
      "This river crosses a national boundary. A continuous named path across the border has not been verified.",
    national_border_proximity:
      "A mapped endpoint is close to an international border and may describe only a national section. The whole river’s coordinates remain unresolved.",
    national_name_boundaries_unavailable:
      "INEGI supplies flow geometry and separate river-name labels, but does not establish the full named river’s boundaries. Start and end coordinates remain unresolved.",
    missing_audit: "The geometry audit is unavailable for this record.",
  };
  if (geometry.status === "derived") {
    panel.append(text("strong", "Upstream point and river mouth"));
    for (const [prefix, label] of [
      ["upstream", "Approximate upstream point"],
      ["downstream", "River mouth"],
    ])
      panel.append(
        text(
          "p",
          label +
            ": " +
            geometry[prefix + "Lat"].toFixed(5) +
            "°, " +
            geometry[prefix + "Lon"].toFixed(5) +
            "°",
        ),
      );
    panel.append(
      text(
        "p",
        "The upstream point is an approximate location on the upper mapped river, not a surveyed spring. The mouth requires separate outlet or confluence evidence. WGS84 coordinates.",
      ),
    );
    const maps = riverMapLinks(geometry);
    if (maps) {
      const links = text("p", "");
      for (const [href, label] of [
        [maps.area, "View endpoint area · OpenStreetMap ↗"],
        [maps.mouth, "View river mouth · Google Maps ↗"],
      ]) {
        if (!href) continue;
        const link = text("a", label);
        link.href = href;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        links.append(link, document.createElement("br"));
      }
      panel.append(
        links,
        text(
          "p",
          "The area map frames the two endpoints and pins the mouth. River bends can extend outside this box; it does not trace the river’s course.",
        ),
      );
    }
    if (geometry.mouthEvidence)
      panel.append(text("p", "Mouth evidence: " + geometry.mouthEvidence));
    const source = text(
      "a",
      "Geometry source: " +
        (geometry.sourceName || "GSriver") +
        " · " +
        geometry.geometryId +
        " ↗",
    );
    source.href = geometry.sourceUrl;
    source.target = "_blank";
    source.rel = "noreferrer";
    panel.append(source);
    if (
      geometry.mouthSourceUrl &&
      geometry.mouthSourceUrl !== geometry.sourceUrl
    ) {
      const mouthSource = text("a", "Official mouth source ↗");
      mouthSource.href = geometry.mouthSourceUrl;
      mouthSource.target = "_blank";
      mouthSource.rel = "noreferrer";
      panel.append(mouthSource);
    }
  } else {
    panel.append(
      text(
        "strong",
        geometry.status === "loading"
          ? "Geometry comparison loading…"
          : "Whole-river extent unresolved",
      ),
    );
    panel.append(
      text(
        "p",
        reasons[geometry.reason] || "Waiting for the geometry comparison.",
      ),
    );
  }
  panel.append(text("h4", "Reported coordinates / may describe a section"));
  if (["unavailable", "loading"].includes(endpoint.status)) {
    panel.append(
      text(
        "p",
        endpoint.status === "loading"
          ? "Endpoint enrichment is loading. The point below is only a reference location."
          : "Unresolved: no reliably matched reported endpoint coordinates in the current sources. The point below is only a reference location.",
      ),
    );
  } else {
    for (const [prefix, label] of [
      ["source", "Reported source / section start"],
      ["mouth", "Reported mouth / section end"],
    ]) {
      panel.append(text("strong", label));
      const lat = endpoint[prefix + "Lat"],
        lon = endpoint[prefix + "Lon"];
      panel.append(
        text(
          "p",
          Number.isFinite(lat) && Number.isFinite(lon)
            ? lat.toFixed(5) + "°, " + lon.toFixed(5) + "°"
            : "Not available in the matched source",
        ),
      );
    }
    if (endpoint.qualityNote) panel.append(text("p", endpoint.qualityNote));
    panel.append(
      text(
        "small",
        endpoint.authority +
          " · " +
          endpoint.datum +
          " · " +
          (endpoint.authority === "USGS GNIS"
            ? "Matched by name and location within 50 metres."
            : "Linked by river ID to explicit endpoint coordinates."),
      ),
    );
    const link = text("a", "View endpoint source ↗");
    link.href = endpoint.sourceUrl;
    link.target = "_blank";
    link.rel = "noreferrer";
    panel.append(link);
    if (endpoint.receivingUrl) {
      const receiving = text("a", "Receiving waterbody record ↗");
      receiving.href = endpoint.receivingUrl;
      receiving.target = "_blank";
      receiving.rel = "noreferrer";
      panel.append(receiving);
    } else {
      panel.append(
        text(
          "p",
          "Receiving river, lake or sea: not supplied by this matched source.",
        ),
      );
    }
  }
  const dl = $("detail-facts");
  dl.replaceChildren();
  for (const [key, value] of [
    ["Latitude", row.lat.toFixed(5) + "°"],
    ["Longitude", row.lon.toFixed(5) + "°"],
    ["Recorded country", row.country],
    ["Country memberships", (row.countryCodes || [row.countryCode]).join(", ")],
  ]) {
    const div = document.createElement("div");
    div.append(text("dt", key), text("dd", value));
    dl.append(div);
  }
  $("detail-aliases").textContent = row.aliases?.length
    ? "Also recorded as " + row.aliases.slice(0, 5).join(" · ")
    : "No alternative names in this pilot record.";
  $("source-link").href =
    "https://www.geonames.org/" + encodeURIComponent(row.id);
  $("source-link").hidden = false;
  for (const b of document.querySelectorAll(".river-result"))
    b.setAttribute("aria-pressed", String(b.dataset.id === row.id));
}
function results(data) {
  const box = $("results");
  box.replaceChildren();
  $("result-count").textContent =
    data.items.length +
    (data.featured ? " handpicked rivers" : " on this page");
  $("results-title").textContent = inputs.river.value.trim()
    ? "Matches for “" + inputs.river.value.trim() + "”"
    : "A few places to begin";
  if (!data.items.length)
    box.append(
      text(
        "p",
        data.message ||
          "No matches. Try another name or turn on typo matching.",
        "empty",
      ),
    );
  let featuredGroup;
  for (const row of data.items) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "river-result";
    button.dataset.id = row.id;
    button.setAttribute("aria-pressed", String(state.selected === row.id));
    const name = document.createElement("span");
    name.append(
      text("strong", row.displayName || row.name),
      text("small", locationLabel(row)),
    );
    button.append(name, text("span", "↗", "arrow"));
    button.addEventListener("click", () => showDetail(row));
    box.append(button);
  }
  $("previous").disabled = state.offset === 0;
  $("next").disabled = !data.hasMore || state.offset >= 180;
  $("page-label").textContent = data.featured
    ? "Start here"
    : "Page " + (state.offset / 20 + 1);
  notice(
    data.message ||
      (data.items.length
        ? "Choose a river to open its map."
        : "No results. Try another name. The directory may not list every river."),
  );
}
async function searchRiver(suggest = false) {
  const c = invalidate("river"),
    seq = c.seq;
  const q = inputs.river.value.trim();
  close("river");
  if (!state.ready) return;
  const minimum = $("fuzzy").checked ? 4 : 3;
  if (q && [...q].length < minimum) {
    notice(
      "Type at least " + minimum + " characters, or clear the name to browse.",
    );
    $("results").replaceChildren(
      text("p", "Keep typing to search the pilot.", "empty"),
    );
    $("previous").disabled = true;
    $("next").disabled = true;
    return;
  }
  const payload = {
    kind: "river",
    q,
    group: true,
    mode: $("fuzzy").checked ? "fuzzy" : "prefix",
    offset: state.offset,
  };
  notice("Looking through the river directory…");
  try {
    const data = await request("river", payload, seq);
    if (!data || seq !== c.seq) return;
    results(data);
    if (suggest && q && document.activeElement === inputs.river)
      options("river", data.items.slice(0, 5));
  } catch (error) {
    if (error.name === "AbortError" || seq !== c.seq) return;
    notice(error.message, true);
    $("results").replaceChildren(
      text(
        "p",
        "The search did not complete. Change the search or try again shortly.",
        "empty",
      ),
    );
    $("previous").disabled = true;
    $("next").disabled = true;
  }
}
for (const [kind, input] of Object.entries(inputs)) {
  input.addEventListener("input", () => {
    stats.inputs++;
    counters();
    const c = invalidate(kind);
    close(kind);
    state.offset = 0;
    c.timer = setTimeout(
      () => searchRiver(true),
      $("debounce").checked ? 180 : 0,
    );
  });
  input.addEventListener("blur", () =>
    setTimeout(() => {
      if (document.activeElement !== input) close(kind);
    }, 120),
  );
  input.addEventListener("keydown", (e) => {
    const list = lists[kind];
    if (e.key === "Escape") {
      e.preventDefault(); // Close suggestions without clearing a native search input.
      close(kind);
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      if (!$(kind + "-options").hidden && list?.index >= 0)
        choose(kind, list.rows[list.index]);
      else if (kind === "river") searchRiver();
      return;
    }
    if (
      !["ArrowDown", "ArrowUp"].includes(e.key) ||
      $(kind + "-options").hidden ||
      !list?.rows.length
    )
      return;
    e.preventDefault();
    list.index =
      (list.index + (e.key === "ArrowDown" ? 1 : -1) + list.rows.length) %
      list.rows.length;
    for (const [i, b] of [
      ...$(kind + "-options").querySelectorAll("button"),
    ].entries())
      b.setAttribute("aria-selected", String(i === list.index));
    input.setAttribute("aria-activedescendant", kind + "-option-" + list.index);
    $(kind + "-option-" + list.index).scrollIntoView({ block: "nearest" });
  });
}
$("reset").addEventListener("click", () => {
  for (const kind of Object.keys(inputs)) {
    invalidate(kind);
    close(kind);
    inputs[kind].value = "";
  }
  Object.assign(state, {
    offset: 0,
  });
  searchRiver();
});
for (const button of document.querySelectorAll("[data-example]"))
  button.addEventListener("click", () => {
    $("reset").click();
    inputs.river.value = button.dataset.example;
    searchRiver();
  });
$("previous").addEventListener("click", () => {
  state.offset = Math.max(0, state.offset - 20);
  searchRiver();
});
$("next").addEventListener("click", () => {
  state.offset += 20;
  searchRiver();
});
$("fuzzy").addEventListener("change", () => {
  state.offset = 0;
  searchRiver();
});
$("cache").addEventListener("change", () => cache.clear());
$("reset-stats").addEventListener("click", () => {
  stats.inputs = stats.requests = stats.cache = 0;
  counters();
  $("stat-lookup").textContent = $("stat-roundtrip").textContent = "—";
  cache.clear();
});
async function init() {
  try {
    const response = await fetch("/day/10/api/status");
    if (!response.ok)
      throw Error("The river directory is not available. Reload to try again.");
    const data = await response.json();
    state.ready = data.ready;
    if (
      state.endpointReady !== data.endpoints.ready ||
      state.geometryReady !== data.geometry.ready
    )
      cache.clear();
    state.geometryReady = data.geometry.ready;
    state.endpointReady = data.endpoints.ready;
    $("load-state").textContent = data.ready
      ? "READY TO EXPLORE"
      : number(data.imported) + " / " + number(data.records) + " LOADED";
    const endpointCounts = Object.values(data.endpoints.coverage);
    const paired = endpointCounts.reduce((sum, c) => sum + (c.both || 0), 0);
    const partial = endpointCounts.reduce(
      (sum, c) => sum + (c.sourceOnly || 0) + (c.mouthOnly || 0),
      0,
    );
    const derived = Object.values(data.geometry.coverage).reduce(
      (sum, c) => sum + (c.derived || 0),
      0,
    );
    $("endpoint-coverage").textContent = data.geometry.ready
      ? "Geometry checked for all " +
        number(data.records) +
        " records: " +
        number(derived) +
        " approximate upstream points with supported mouths; " +
        number(data.records - derived) +
        " unresolved. Separately, " +
        number(paired) +
        " records have two reported coordinates and " +
        number(partial) +
        " have one; these may describe sections. Unresolved rivers remain searchable."
      : "Geometry enrichment is loading. Unresolved rivers remain searchable; reference points are not river endpoints.";
    const national = data.geometry.national;
    if (national) {
      const progress = Object.entries(national)
        .map(
          ([country, count]) =>
            country +
            ": " +
            number(count.completed) +
            " / " +
            number(count.expected) +
            " regional packages",
        )
        .join(" · ");
      $("national-coverage").textContent =
        "National source processing — " +
        progress +
        ". Processing a package does not mean every river in it has verified endpoints.";
    }
    const audit = data.identityAudit;
    if (audit)
      $("identity-coverage").textContent =
        number(audit.recordsEvaluated) +
        " source records checked across all three countries. " +
        number(data.mergedGroups) +
        " supported groups consolidate " +
        number(data.records - data.consolidatedEntries) +
        " duplicate entries. " +
        number(audit.unresolvedCandidateRecords) +
        " records have possible relationships that remain unresolved; they are not silently merged. Channels and sections appear under their supported parent river. Distinct tributaries stay separate.";
    $("coverage-total").textContent =
      number(data.consolidatedEntries || data.records) +
      " river entries in North America";
    $("coverage-list").replaceChildren(
      ...data.coverage.map((c) => {
        const div = document.createElement("div");
        const ep = data.endpoints.coverage[c.code] || {};
        const mapped = data.geometry.coverage[c.code] || {};
        div.append(
          text("span", c.name),
          text("strong", number(c.included)),
          text(
            "small",
            number(mapped.derived || 0) +
              " upstream-and-mouth pairs · " +
              number(mapped.unresolved || 0) +
              " unresolved. " +
              number(ep.both || 0) +
              " pairs of separately reported coordinates.",
          ),
        );
        return div;
      }),
    );
    $("dataset-version").textContent = "GeoNames snapshot · " + data.retrieved;
    if (data.ready) {
      searchRiver();
      if (!data.endpoints.ready || !data.geometry.ready) setTimeout(init, 5000);
    } else {
      notice(
        "The pilot is being imported. This page will check again shortly.",
      );
      setTimeout(init, 5000);
    }
  } catch (error) {
    notice(error.message, true);
  }
}
init();
fetch("/day/10/measurements.json")
  .then((r) => (r.ok ? r.json() : null))
  .then((data) => {
    if (!data) return;
    const panel = $("measurement-body");
    panel.replaceChildren();
    const grid = document.createElement("div");
    grid.className = "measurement-grid";
    for (const m of data.metrics) {
      const div = document.createElement("div");
      div.append(
        text("span", m.label),
        text("strong", m.value),
        text("small", m.detail),
      );
      grid.append(div);
    }
    panel.append(grid, text("p", data.note, "field-note"));
  })
  .catch(() => {});
