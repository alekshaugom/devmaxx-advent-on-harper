const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

// Sample the end of the gesture, including pointerup. A final stationary
// mousemove or a browser that coalesces move events shouldn't kill a throw.
export function launch(start, samples, end) {
  const x = clamp(end.x, 5, 395),
    y = clamp(end.y + 8, 18, 185);
  const tap = Math.hypot(end.x - start.x, end.y - start.y) < 5;
  const from = samples.find((p) => end.time - p.time <= 100) || samples.at(-1);
  const dt = Math.max(24, end.time - from.time) / 1000;
  let vx = (end.x - from.x) / dt,
    vy = (end.y - from.y) / dt;
  if (tap) {
    vx = x < 200 ? 105 : -105;
    vy = -285;
  } else if (Math.hypot(vx, vy) < 70) {
    vx = (end.x - start.x) * 1.5;
    vy = -165;
  }
  return { x, y, vx: clamp(vx, -350, 350), vy: clamp(vy, -350, 350) };
}

export function interact(canvas, tip, hit, send, paint) {
  let press = null,
    hover = null;
  const aim = document.createElement("span");
  aim.className = "aim";
  canvas.after(aim);
  function point(e) {
    const r = canvas.getBoundingClientRect();
    return {
      x: clamp(((e.clientX - r.left) * canvas.width) / r.width, 0, 400),
      y: clamp(((e.clientY - r.top) * canvas.height) / r.height, 0, 225),
      time: e.timeStamp,
    };
  }
  function show(target) {
    const x = target.x + target.w / 2,
      y = target.y + target.h / 2;
    aim.style.left = x / 4 + "%";
    aim.style.top = y / 2.25 + "%";
    aim.style.width = target.w / 4 + "%";
    aim.style.height = target.h / 2.25 + "%";
    aim.hidden = target.w > 80;
  }
  function hide() {
    hover = null;
    tip.hidden = true;
    aim.hidden = true;
  }
  hide();
  function track() {
    if (!hover || press) return;
    const { x, y } = hover;
    const target = hit(x, y);
    if (!target) return hide();
    show(target);
    canvas.style.cursor = target.key.startsWith("elf ") ? "grab" : "pointer";
    tip.hidden = false;
    if (tip.textContent !== target.label) tip.textContent = target.label;
    tip.style.left = clamp(x / 4, 25, 75) + "%";
    tip.style.top = (y < 38 ? y + 38 : y - 14) / 2.25 + "%";
  }
  canvas.onpointermove = (e) => {
    const p = point(e);
    if (!press) {
      if (e.pointerType !== "touch") {
        hover = p;
        track();
      }
      return;
    }
    if (press.pointer !== e.pointerId || press.id === undefined) return;
    const pose = launch(press.start, press.samples, p);
    press.samples.push(p);
    while (press.samples.length > 2 && p.time - press.samples[1].time > 100)
      press.samples.shift();
    paint({ ...pose, id: press.id, angle: 0 });
  };
  canvas.onpointerleave = () => {
    if (!press) hide();
  };
  canvas.onpointerdown = (e) => {
    if (e.button !== 0 || press) return;
    const start = point(e);
    const target = hit(start.x, start.y, e.pointerType === "touch" ? 5 : 0);
    if (!target) return;
    hide();
    canvas.setPointerCapture(e.pointerId);
    press = { start, pointer: e.pointerId, key: target.key, samples: [start] };
    if (target.key.startsWith("elf ")) {
      press.id = Number(target.key.slice(4));
      canvas.style.cursor = "grabbing";
      paint({ ...launch(start, [start], start), id: press.id, angle: 0 });
    } else show(target);
  };
  function release() {
    press = null;
    canvas.style.cursor = "pointer";
    hide();
    paint(null);
  }
  canvas.onlostpointercapture = canvas.onpointercancel = (e) => {
    if (press?.pointer === e.pointerId) release();
  };
  canvas.onpointerup = (e) => {
    if (press?.pointer !== e.pointerId) return;
    const end = point(e);
    let key = press.key;
    if (press.id !== undefined) {
      const { x, y, vx, vy } = launch(press.start, press.samples, end);
      key = "throw " + [press.id + 1, x, y, vx, vy].map(Math.round).join(" ");
    }
    release();
    send(key);
    const pulse = document.createElement("span");
    pulse.className = "impact";
    pulse.style.left = end.x / 4 + "%";
    pulse.style.top = end.y / 2.25 + "%";
    canvas.after(pulse);
    setTimeout(() => pulse.remove(), 450);
  };
  return track;
}
