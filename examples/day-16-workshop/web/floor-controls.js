import { MACHINES } from "./model.js";
import { POS, WIDTH, HEIGHT } from "./scene.js";
// Real, keyboard-accessible DOM controls are anchored to the drawn machines.
// The canvas is only the illustration; controls change the shared factory model.
export function floorControls(host, getFactory, select, changed, report) {
  const controls = [];
  function speed(i, value) {
    getFactory().machines[i].speed = Math.max(
      0,
      Math.min(200, Math.round(value / 10) * 10),
    );
    select(i);
    changed();
  }
  MACHINES.forEach((machine, i) => {
    const panel = document.createElement("div");
    panel.className = "station-control";
    panel.setAttribute("role", "group");
    panel.setAttribute("aria-label", machine.name + " controls");
    panel.style.left = (POS[i][0] / WIDTH) * 100 + "%";
    panel.style.top = ((POS[i][1] + 52) / HEIGHT) * 100 + "%";
    const title = document.createElement("button");
    title.className = "station-name";
    title.textContent = String(i + 1).padStart(2, "0") + " " + machine.name;
    title.setAttribute("aria-label", "Inspect " + machine.name);
    title.onclick = () => select(i);
    const row = document.createElement("div");
    row.className = "dial-row";
    const minus = document.createElement("button");
    minus.textContent = "−";
    minus.className = "dial-step";
    minus.setAttribute("aria-label", "Slow down " + machine.name);
    minus.onclick = () => speed(i, getFactory().machines[i].speed - 10);
    const knob = document.createElement("div");
    knob.className = "station-knob";
    knob.tabIndex = 0;
    knob.setAttribute("role", "slider");
    knob.setAttribute("aria-label", machine.name + " speed dial");
    knob.setAttribute("aria-valuemin", "0");
    knob.setAttribute("aria-valuemax", "200");
    knob.title =
      "Drag up or right to speed up. Down or left to slow down. Arrow keys change by 10%.";
    const needle = document.createElement("span");
    needle.className = "knob-needle";
    knob.append(needle);
    let drag = null;
    knob.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      select(i);
      knob.focus();
      drag = {
        x: e.clientX,
        y: e.clientY,
        value: getFactory().machines[i].speed,
      };
      knob.setPointerCapture(e.pointerId);
    });
    knob.addEventListener("pointermove", (e) => {
      if (drag)
        speed(i, drag.value + (e.clientX - drag.x - (e.clientY - drag.y)) * 2);
    });
    const release = () => {
      drag = null;
    };
    knob.addEventListener("pointerup", release);
    knob.addEventListener("pointercancel", release);
    knob.addEventListener("lostpointercapture", release);
    knob.addEventListener("keydown", (e) => {
      const value = getFactory().machines[i].speed;
      const v = {
        ArrowUp: value + 10,
        ArrowRight: value + 10,
        ArrowDown: value - 10,
        ArrowLeft: value - 10,
        PageUp: value + 50,
        PageDown: value - 50,
        Home: 0,
        End: 200,
      }[e.key];
      if (v !== undefined) {
        e.preventDefault();
        speed(i, v);
      }
    });
    const plus = document.createElement("button");
    plus.textContent = "+";
    plus.className = "dial-step";
    plus.setAttribute("aria-label", "Speed up " + machine.name);
    plus.onclick = () => speed(i, getFactory().machines[i].speed + 10);
    const readout = document.createElement("output");
    readout.className = "dial-readout";
    readout.setAttribute("aria-label", machine.name + " speed");
    row.append(minus, knob, plus, readout);
    const actions = document.createElement("div");
    actions.className = "station-actions";
    const pause = document.createElement("button"),
      cool = document.createElement("button");
    pause.onclick = () => {
      const m = getFactory().machines[i];
      if (m.jammed && !m.repair) m.repair = 5;
      else if (!m.repair) m.paused = !m.paused;
      select(i);
      changed();
    };
    cool.onclick = () => {
      const f = getFactory(),
        m = f.machines[i];
      if (!m.cooling && f.machines.filter((m) => m.cooling).length >= 3) {
        report(
          "All three cooling connections are in use. Turn one off before cooling another machine.",
        );
        return;
      }
      m.cooling = !m.cooling;
      select(i);
      changed();
    };
    actions.append(pause, cool);
    panel.append(title, row, actions);
    host.append(panel);
    controls.push({ panel, knob, readout, pause, cool });
  });
  return (selected) => {
    const f = getFactory();
    controls.forEach(({ panel, knob, readout, pause, cool }, i) => {
      const m = f.machines[i];
      panel.classList.toggle("selected", selected === i);
      panel.classList.toggle("jammed", m.jammed);
      knob.setAttribute("aria-valuenow", String(m.speed));
      knob.setAttribute("aria-valuetext", m.speed + " percent");
      knob.style.setProperty("--angle", (m.speed / 200) * 270 - 135 + "deg");
      readout.textContent = m.speed + "%";
      pause.textContent = m.repair
        ? "Fixing…"
        : m.jammed
          ? "Repair"
          : m.paused
            ? "Resume"
            : "Pause";
      pause.disabled = !!m.repair;
      pause.setAttribute(
        "aria-label",
        (m.jammed ? "Repair " : m.paused ? "Resume " : "Pause ") +
          MACHINES[i].name,
      );
      cool.textContent = "❄ " + (m.cooling ? "On" : "Off");
      cool.setAttribute("aria-label", "Cooling for " + MACHINES[i].name);
      cool.setAttribute("aria-pressed", String(m.cooling));
    });
  };
}
