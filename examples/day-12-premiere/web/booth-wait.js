import { boothAvailability, countdownText } from "./booth/availability.js";
const tabs = document.querySelector(".day-tabs");
const banner = document.createElement("aside");
banner.className = "booth-wait";
banner.hidden = true;
const note = document.createElement("span"),
  link = document.createElement("a");
link.href = "/day/12/";
link.textContent = "Check the Video Booth ↗";
banner.append(note, link);
tabs.after(banner);
let next = null,
  wasWaiting = false,
  lastCheck = 0,
  busy = false;
async function check() {
  if (busy) return;
  busy = true;
  lastCheck = Date.now();
  try {
    const response = await fetch("/day/12/api/booth/state");
    if (!response.ok) throw Error();
    const state = await response.json();
    if (boothAvailability(state) === "waiting") {
      wasWaiting = true;
      next = state.nextSeatAt;
      banner.hidden = false;
      render();
    } else if (wasWaiting) {
      next = null;
      banner.hidden = false;
      note.textContent =
        "A recording seat is available now. Come back to the booth when you’re ready.";
    }
  } catch {
    if (wasWaiting) {
      note.textContent = "Open the booth to check the next recording seat.";
    }
  } finally {
    busy = false;
  }
}
function render() {
  if (next) {
    const clock = new Date(next).toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit",
      second: "2-digit",
    });
    note.textContent =
      next > Date.now()
        ? `Booth full · Next seat at ${clock} · ${countdownText(next).replace("left", "to go")}`
        : "Checking for an open booth seat…";
  }
}
check();
setInterval(() => {
  render();
  if (Date.now() - lastCheck >= (next && next <= Date.now() ? 1000 : 15000))
    check();
}, 1000);
