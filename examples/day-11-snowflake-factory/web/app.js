import { EPOCH, pack, unpack, experiment } from "./generator.js";
import { crystalSVG, exportSVG, createCrystalRenderer } from "./crystal.js";
import { createSnowfall } from "./snowfall.js";
const $ = (selector) => document.querySelector(selector);
let current = pack(EPOCH + 29765432101, 1, 117),
  colored = true,
  gallery = [],
  busy = false,
  scenario = "rollback";
let selectionRevision = 0,
  copiedId = null;
const renderMain = createCrystalRenderer($("#crystal"));
const renderInspected = createCrystalRenderer($("#after-crystal"));
const formatMs = (value) =>
  value < 0.001 ? "<0.001 ms" : `${value.toFixed(3)} ms`;
function message(selector, text, error = false) {
  $(selector).textContent = text;
  $(selector).classList.toggle("error", error);
}
function draw(id, origin, before = id, field = "all") {
  selectionRevision++;
  const part = unpack(id);
  current = id;
  renderMain(id, { colored });
  $("#origin").textContent = origin;
  $("#snowflake-id").textContent = id;
  $("#part-time").textContent = new Date(part.timestamp)
    .toISOString()
    .replace("T", " ")
    .replace("Z", " UTC");
  $("#part-worker").textContent = String(part.worker);
  $("#part-sequence").textContent = `${part.sequence} / 4095`;
  $("#bits-time").textContent = part.bits.slice(0, 41);
  $("#bits-worker").textContent = part.bits.slice(41, 51);
  $("#bits-sequence").textContent = part.bits.slice(51);
  $("#inspect-id").value = id;
  $("#before-crystal").innerHTML = crystalSVG(before);
  renderInspected(before, { instant: true });
  renderInspected(id);
  $("#before-id").textContent = before;
  $("#after-id").textContent = id;
  for (const [side, value] of [
    ["before", before],
    ["after", id],
  ]) {
    const p = unpack(value);
    $("#" + side + "-parts").textContent =
      `${new Date(p.timestamp).toISOString().slice(11, 23)} UTC · worker ${p.worker} · seq ${p.sequence}`;
  }
  $("#comparison-result").textContent =
    before === id
      ? "Same ID → same exact crystal."
      : `Different ID → different geometry.${field !== "all" ? " Only the " + field + " field changed." : ""}`;
  highlight(field);
  for (const button of $("#gallery").children)
    button.setAttribute("aria-pressed", String(button.dataset.id === id));
}
function renderGallery() {
  $("#gallery").replaceChildren(
    ...gallery.map((id) => {
      const part = unpack(id),
        button = document.createElement("button");
      button.className = "specimen";
      button.dataset.id = id;
      button.setAttribute(
        "aria-label",
        `Inspect snowflake ${id}, worker ${part.worker}, sequence ${part.sequence}`,
      );
      button.setAttribute("aria-pressed", String(id === current));
      button.innerHTML =
        crystalSVG(id, { labelled: false }) +
        `<span>W${part.worker} · ${part.sequence}</span>`;
      button.addEventListener("click", () => {
        draw(id, "ISSUED BY THIS FACTORY");
        message(
          "#status",
          "Selected a saved specimen. No new ID was generated.",
        );
      });
      return button;
    }),
  );
  $("#collection-note").textContent =
    `${gallery.length} specimens · select one to look closer`;
}
async function responseJSON(response) {
  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error(
      "The factory returned an unreadable response. Please try again.",
    );
  }
  if (!response.ok)
    throw new Error(
      data.title ||
        data.message ||
        `The factory is unavailable (${response.status}). Please try again.`,
    );
  return data;
}
async function make(blizzard) {
  if (busy) return;
  busy = true;
  $("#make").disabled = $("#blizzard").disabled = true;
  message(
    "#status",
    blizzard
      ? "A little snowstorm is on its way…"
      : "Making your snowflake on Harper…",
  );
  const start = performance.now();
  try {
    const data = await responseJSON(
      await fetch("/day/11/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          worker: blizzard ? "all" : Number($("#worker").value),
          count: blizzard ? 128 : 1,
        }),
        signal: AbortSignal.timeout(15000),
      }),
    );
    const roundTrip = performance.now() - start;
    const all = data.batches.flatMap((batch) => batch.ids);
    const specimens = data.batches.flatMap((batch) => batch.ids.slice(-12));
    gallery = [...new Set([...specimens.reverse(), ...gallery])].slice(0, 36);
    draw(all.at(-1), "ISSUED ON HARPER · PERSISTED");
    renderGallery();
    if (blizzard) snowfall.open(all);
    $("#metric-count").textContent = data.total;
    $("#metric-generation").textContent = formatMs(data.generationMs);
    $("#metric-save").textContent = formatMs(data.persistenceMs);
    $("#metric-browser").textContent = formatMs(roundTrip);
    $("#measurement-note").textContent =
      `${data.batches.length} logical worker${data.batches.length > 1 ? "s" : ""} · ${data.duplicates} duplicates in this batch · ${formatMs(data.serverMs)} elapsed on server. Worker timings are summed; parallel work can exceed elapsed time.`;
    message(
      "#status",
      `${data.total} ID${data.total === 1 ? "" : "s"} issued and committed. ${blizzard ? "Watch each ID fall as its own snowflake." : "This one is yours to keep."}`,
    );
  } catch (error) {
    message(
      "#status",
      error.name === "TimeoutError"
        ? "The request timed out. A batch may have committed; retrying makes new IDs."
        : error.message,
      true,
    );
  } finally {
    busy = false;
    $("#make").disabled = $("#blizzard").disabled = false;
  }
}
const snowfall = createSnowfall((id) => {
  draw(id, "ISSUED BY THIS FACTORY");
  message(
    "#inspect-status",
    "Caught in the snowfall. Change one field to see which branches belong to it.",
  );
  $("#inspector").scrollIntoView({
    behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "instant"
      : "smooth",
    block: "start",
  });
  $("#inspect-id").focus({ preventScroll: true });
});
$("#make").addEventListener("click", () => make(false));
$("#blizzard").addEventListener("click", () => make(true));
$("#color").addEventListener("click", () => {
  colored = !colored;
  $("#color").setAttribute("aria-pressed", String(colored));
  $("#color").textContent = `Field colors ${colored ? "on" : "off"}`;
  draw(current, $("#origin").textContent);
});
$("#copy").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(current);
    copiedId = current;
    message("#copy-note", "ID copied.");
    message(
      "#status",
      "Your snowflake’s ID is copied. Paste it in the recreation panel below.",
    );
  } catch {
    message(
      "#status",
      "Clipboard is unavailable. Select and copy the ID above.",
      true,
    );
  }
});
$("#download").addEventListener("click", () => {
  const url = URL.createObjectURL(
    new Blob([exportSVG(current)], { type: "image/svg+xml" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = `snowflake-${current}.svg`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  message(
    "#status",
    "Your snowflake SVG is ready to keep. Its ID is in the filename.",
  );
});
$("#inspect-id").addEventListener("focus", () => $("#inspect-id").select());
$("#inspect-form").addEventListener("submit", (event) => {
  event.preventDefault();
  try {
    draw(
      $("#inspect-id").value.trim(),
      "INSPECTED LOCALLY · NOT CERTIFIED AS ISSUED",
      copiedId || current,
    );
    message(
      "#inspect-status",
      "Drawn here beside the previous ID. Same number? Same crystal. Different number? Different branches.",
    );
  } catch (error) {
    message("#inspect-status", error.message, true);
  }
});
for (const button of document.querySelectorAll("[data-tweak]"))
  button.addEventListener("click", () => {
    const part = unpack(current);
    try {
      const field = button.dataset.tweak;
      if (field === "time") part.timestamp++;
      if (field === "worker") part.worker = (part.worker + 1) % 1024;
      if (field === "sequence") part.sequence = (part.sequence + 1) % 4096;
      draw(
        pack(part.timestamp, part.worker, part.sequence),
        "LOCAL VARIATION · NOT ISSUED",
        current,
        field,
      );
      highlight(field);
      message(
        "#inspect-status",
        `Changed only ${field}. Watch its highlighted branches adjust.`,
      );
    } catch (error) {
      message("#inspect-status", error.message, true);
    }
  });
function highlight(field) {
  for (const preview of document.querySelectorAll(".encoded-crystal"))
    preview.dataset.focus = field;
  for (const button of document.querySelectorAll("[data-highlight]"))
    button.setAttribute(
      "aria-pressed",
      String(button.dataset.highlight === field),
    );
}
for (const button of document.querySelectorAll("[data-highlight]"))
  button.addEventListener("click", () => highlight(button.dataset.highlight));
function showExperiment(kind, replay = false) {
  scenario = kind;
  const result = experiment(kind);
  const titles = {
    rollback: [
      "CLOCK ROLLBACK",
      "Same number. Same snowflake. That’s a problem.",
    ],
    burst: [
      "SEQUENCE EXHAUSTION",
      "There’s only so much room in a millisecond.",
    ],
    worker: ["WORKER ID COLLISION", "Two workers need two names."],
  };
  $("#experiment-label").textContent = `${titles[kind][0]} / SIMULATION`;
  $("#experiment-title").textContent = titles[kind][1];
  $("#experiment-steps").replaceChildren(
    ...result.steps.map((text) => {
      const li = document.createElement("li");
      li.textContent = text;
      return li;
    }),
  );
  $("#experiment-pictures").innerHTML = [
    [result.before, "Original", "Already issued"],
    [result.unsafe, "Unsafe repeat", "Same exact geometry"],
    [result.after, "Protected result", "A different ID"],
  ]
    .map(
      ([id, title, caption]) =>
        `<figure>${crystalSVG(id, { labelled: false })}<figcaption><strong>${title}</strong>${caption}</figcaption><code>${id}</code></figure>`,
    )
    .join("");
  $("#experiment-pictures").classList.remove("replay");
  if (replay)
    requestAnimationFrame(() =>
      $("#experiment-pictures").classList.add("replay"),
    );
  $("#experiment-status").textContent =
    `${replay ? "Replay complete. " : ""}Unsafe path: 1 repeated ID. Protected path: 0 repeated IDs in this scenario.`;
  for (const button of document.querySelectorAll("[data-experiment]"))
    button.setAttribute(
      "aria-pressed",
      String(button.dataset.experiment === kind),
    );
}
for (const button of document.querySelectorAll("[data-experiment]"))
  button.addEventListener("click", () =>
    showExperiment(button.dataset.experiment, true),
  );
$("#replay").addEventListener("click", () => showExperiment(scenario, true));
draw(current, "ILLUSTRATIVE SPECIMEN · NOT YET ISSUED");
showExperiment("rollback");
const loadingRevision = selectionRevision;
try {
  const data = await responseJSON(
    await fetch("/day/11/api/recent", { signal: AbortSignal.timeout(10000) }),
  );
  if (selectionRevision !== loadingRevision)
    throw Object.assign(new Error("Selection changed"), { stale: true });
  gallery = [...new Set(data.ids)]
    .sort((a, b) => (BigInt(a) > BigInt(b) ? -1 : 1))
    .slice(0, 36);
  renderGallery();
  if (gallery.length) {
    draw(gallery[0], "RECENT SPECIMEN · SAVED ON HARPER");
    message(
      "#status",
      "Restored a recent specimen. Make a new snowflake to see fresh timings.",
    );
  }
} catch (error) {
  if (!error.stale && selectionRevision === loadingRevision)
    message(
      "#status",
      `Recent specimens could not load. ${error.message}`,
      true,
    );
}
