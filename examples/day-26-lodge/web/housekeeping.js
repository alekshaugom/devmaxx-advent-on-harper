// A shift belongs to this browser. Completing a task never frees shared inventory.
const storageKey = "lodge.housekeeping.v1";
let shift;
export const steps = 15;
function save() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(shift));
  } catch {
    /* Private browsing can restrict storage. */
  }
}
export function assignments(data, today) {
  if (!shift || shift.day !== today) {
    let saved;
    try {
      saved = JSON.parse(localStorage.getItem(storageKey));
    } catch {}
    shift = { day: today, tasks: {}, turns: {}, completed: 0 };
    if (saved?.day === today) {
      shift.completed = Number.isSafeInteger(saved.completed)
        ? saved.completed
        : Object.values(saved.tasks || {}).filter((n) => n === steps).length;
      for (const { number } of data.rooms) {
        const n = saved.tasks?.[number];
        if (Number.isFinite(saved.turns?.[number]))
          shift.turns[number] = saved.turns[number];
        if (Number.isInteger(n) && n >= 0 && n <= steps)
          shift.tasks[number] = n;
      }
    }
  }
  const tasks = shift.tasks;
  const inUse = new Set(
    data.stays
      .filter((s) => s.start <= today && today < s.end)
      .map((s) => s.room),
  );
  const rooms = [309, ...Object.keys(data.dirty).map(Number), 204, 112, 402];
  let changed = false;
  for (const number of rooms) {
    if (inUse.has(number)) continue;
    // Each departure can generate one new job. Never reset work in progress.
    const deadline = data.dirty[number];
    if (deadline && deadline !== shift.turns[number]) {
      shift.turns[number] = deadline;
      if (tasks[number] === steps) tasks[number] = 0;
      changed = true;
    }
    if (Object.hasOwn(tasks, number)) continue;
    if (!data.dirty[number] && Object.keys(tasks).length >= 4 && number !== 309)
      continue;
    tasks[number] = 0;
    changed = true;
  }
  if (changed) save();
  return Object.fromEntries(
    Object.entries(tasks).filter(([room]) => !inUse.has(+room)),
  );
}
export const shiftCompletions = () => shift?.completed || 0;
export function tidy(number) {
  if (!(shift?.tasks[number] < steps)) return;
  shift.tasks[number]++;
  if (shift.tasks[number] === steps) shift.completed++;
  save();
  return shift.tasks[number];
}
window.addEventListener("storage", (e) => {
  if (e.key === storageKey) shift = null;
});

// Layered, individually removable objects in a mountain cabin.
const clutter = [
  ["paper", 65, 241, -9],
  ["sock", 228, 241, 30],
  ["mug", 325, 160, 0],
  ["book", 266, 202, -18],
  ["crumbs", 159, 239, 10],
  ["shirt", 95, 173, -12],
  ["paper", 351, 231, 18],
  ["sock", 47, 200, -28],
  ["mug", 301, 250, 9],
  ["book", 124, 218, 16],
  ["crumbs", 371, 201, 0],
  ["shirt", 210, 180, 15],
  ["paper", 184, 211, 10],
  ["sock", 287, 224, -25],
  ["pillow", 157, 161, -12],
];
const art = `<svg viewBox="0 0 400 276" aria-hidden="true" class="cabin">
<defs>
 <linearGradient id="wall" x2="0" y2="1"><stop stop-color="#ffe4b4"/><stop offset="1" stop-color="#dda275"/></linearGradient>
 <linearGradient id="sky" x2="0" y2="1"><stop stop-color="#143954"/><stop offset="1" stop-color="#67b9c5"/></linearGradient>
 <pattern id="planks" width="60" height="19" patternUnits="userSpaceOnUse"><path d="M0 18h60" stroke="#995c40" opacity=".28" stroke-width="2"/></pattern>
 <pattern id="quilt" width="32" height="32" patternUnits="userSpaceOnUse"><path d="M0 10h32M10 0v32" stroke="#ffbd83" stroke-width="9" opacity=".28"/><path d="M0 23h32M23 0v32" stroke="#ffefd6" opacity=".66" stroke-width="2"/></pattern>
 <g id="paper"><path d="M-12 2l5-11 10 2 6-2 3 10-6 8-12 1z" fill="#fffbea" stroke="#9a795e"/><path d="M-7-6l6 7 8-5M-1 1l-3 7" fill="none" stroke="#c5b397" stroke-width="2"/></g>
 <g id="sock"><path d="M-3-15h14v18q0 6-6 7l-14 3q-11 0-7-9l13-4z" fill="#4a617f" stroke="#283d51"/><path d="M-3-11h14M-3-6h14" stroke="#f4d787" stroke-width="3"/></g>
 <g id="mug"><circle cx="9" cy="0" r="6" stroke="#853829" stroke-width="4" fill="none"/><path d="M-11-9h22v14q0 7-11 7t-11-7z" fill="#be4836"/><ellipse cy="-9" rx="10" ry="3.5" fill="#563021" stroke="#ffdaa4" stroke-width="2"/><path d="M0-4v11M-5 1h10" stroke="#fff3c5" stroke-width="2"/></g>
 <g id="book"><path d="M-21-12Q-10-15 0-9q10-6 21-3v26q-10-3-21 0-10-3-21 0z" fill="#ffebbd" stroke="#2d6558" stroke-width="3"/><path d="M0-9v21M-17-5l13 2m-13 4 13 2M4-3l14-2M4 3l14-2" stroke="#a4865e" stroke-width="2"/></g>
 <g id="shirt"><path d="M-10-18l-15 9 6 12 6-4-2 19h30L13-1l6 4 6-12-15-9Q0-5-10-18z" fill="#477e7a" stroke="#225653" stroke-width="2"/><path d="M-13 1h26M-14 9h28" stroke="#ffdc94" stroke-width="4"/></g>
 <g id="crumbs" fill="#5c3521"><circle r="4"/><circle cx="12" cy="-6" r="3"/><circle cx="-14" cy="5" r="3"/><circle cx="9" cy="8" r="2"/><circle cx="-10" cy="-6" r="2"/></g>
 <g id="pillow"><path d="M-24-17Q0-13 23-18Q19 0 24 17Q0 13-24 17Q-20 0-24-17z" fill="#f8bd55" stroke="#985c23" stroke-width="2"/><path d="M0-9L9 0 0 9-9 0z" fill="#fff3ce"/></g>
</defs>
<rect width="400" height="190" fill="url(#wall)"/><rect width="400" height="190" fill="url(#planks)"/>
<path fill="#855032" d="M0 0h400v12H0zM0 163h400v20H0z"/>
<path fill="#c0895a" d="M0 183h400v93H0z"/><path d="M0 196h400M0 214h400M0 239h400M0 269h400M62 183L0 254M131 183l-40 93M200 183v93M269 183l40 93M338 183l62 71" stroke="#955b38" stroke-width="2" opacity=".64"/>
<path d="M95 194h210l47 70H48z" fill="#235d56"/><path d="M100 201h200l34 55H66z" stroke="#ffc87d" fill="none" stroke-width="3"/>
<path d="M91 245l12-10 12 10 12-10 12 10 12-10 12 10 12-10 12 10 12-10 12 10 12-10 12 10 12-10 12 10 12-10 12 10 12-10 12 10" fill="none" stroke="#7cb29d" stroke-width="3"/>
<rect x="254" y="26" width="118" height="102" rx="2" fill="url(#sky)" stroke="#70442c" stroke-width="8"/>
<circle cx="341" cy="48" r="13" fill="#fff7cc"/><path d="M258 99l37-43 30 36 23-17 20 20v29H258" fill="#cbe3ec"/><path d="M295 56l-3 32 33 4z" fill="#80aabe"/>
<path d="M259 108l17-27 10 22 13-25 17 29 25-39 22 36 5-5v25H259" fill="#164e50"/><path d="M258 114q48-13 110-3v13H258" fill="#fff7e6"/>
<path d="M313 26v102M254 78h118" stroke="#76482e" stroke-width="6"/>
<path d="M249 22h127v9H249zM246 124h132v9H246z" fill="#583829"/>
<path d="M25 10q101 65 206 0" fill="none" stroke="#345f43" stroke-width="8"/>
<g fill="#ffcc57" stroke="#fff1af" stroke-width="2"><circle cx="43" cy="23" r="5"/><circle cx="78" cy="37" r="5"/><circle cx="116" cy="43" r="5"/><circle cx="155" cy="41" r="5"/><circle cx="193" cy="32" r="5"/><circle cx="222" cy="18" r="5"/></g>
<rect x="26" y="70" width="195" height="111" rx="15" fill="#78412a" stroke="#55341e" stroke-width="5"/>
<rect x="35" y="79" width="177" height="67" rx="10" fill="#a4633b"/>
<path d="M32 125h185l42 67H14z" fill="#fff3de"/>
<g fill="#fffcf3" stroke="#decbb1" stroke-width="3"><rect x="42" y="100" width="79" height="42" rx="12"/><rect x="128" y="100" width="79" height="42" rx="12"/></g>
<path d="M30 143h197l33 47v17H12v-17z" fill="#ad3e31"/><path d="M30 143h197l33 47v17H12v-17z" fill="url(#quilt)"/>
<path d="M27 145h203" stroke="#fff3dc" stroke-width="10"/><path d="M12 206h248v11H12zM20 216h12v10H20zM239 216h12v10h-12z" fill="#563623"/>
<rect x="270" y="164" width="83" height="46" rx="4" fill="#774630"/><rect x="276" y="172" width="71" height="24" rx="3" fill="#b87147"/><circle cx="313" cy="184" r="3" fill="#ffde88"/>
<path d="M265 161h94v9h-94z" fill="#59331f"/><path d="M291 130v31m-12-2h24" stroke="#745034" stroke-width="6"/><path d="M277 107h27l10 31h-46z" fill="#ffdd8b" stroke="#a96f35" stroke-width="3"/>
${clutter.map(([id, x, y, angle], i) => `<g class="mess" data-piece="${i}" transform="translate(${x} ${y}) rotate(${angle})"><ellipse cy="9" rx="14" ry="5" fill="#45291544"/><use href="#${id}"/></g>`).join("")}
</svg>`;
export function roomArt(number) {
  return `<button id="tidy" type="button" aria-label="Clean room ${number}" aria-describedby="instruction">
 ${art}
 <span class="door"><span>${number}</span></span>
 <span class="finished"><svg viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="38" fill="#15614b" stroke="#fff5d5" stroke-width="4"/><path d="M21 41l13 13 26-29" stroke="#fff" fill="none" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/></svg>Room ready</span></button>
 <div class="line cleaning-label"><b id="instruction"></b><span id="count"></span></div>
 <progress id="clean-progress" max="${steps}" aria-label="Room cleaning progress"></progress>`;
}
export function paintProgress(container, count) {
  const done = count === steps;
  const button = container.querySelector("#tidy");
  if (button.dataset.count === String(count)) return;
  const initial = !button.hasAttribute("data-count");
  button.dataset.count = count;
  button.classList.toggle("complete", done);
  button.disabled = done;
  if (initial && count) button.classList.add("reopened");
  container
    .querySelectorAll(".mess")
    .forEach((piece, i) => piece.classList.toggle("gone", i < count));
  container.querySelector("#instruction").textContent = done
    ? "Cleaning complete"
    : "Tap anywhere in the room to clean";
  container.querySelector("#count").textContent = count + " / " + steps;
  container.querySelector("progress").value = count;
}
