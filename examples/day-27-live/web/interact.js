// Hit testing uses the most recently painted frame, including while paused.
export function interact(canvas, tip, hit, send, paint) {
  let held = null,
    press = null;
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  function point(e) {
    const r = canvas.getBoundingClientRect();
    return {
      x: clamp(((e.clientX - r.left) * canvas.width) / r.width, 0, 400),
      y: clamp(((e.clientY - r.top) * canvas.height) / r.height, 0, 225),
    };
  }
  function move(e) {
    const { x, y } = point(e);
    if (held) {
      if (e.pointerId !== press.pointer) return;
      const dt = Math.max(12, e.timeStamp - held.time) / 1000;
      held.vx = (x - held.x) / dt;
      held.vy = (y + 8 - held.y) / dt;
      held.time = e.timeStamp;
      held.x = clamp(x, 5, 395);
      held.y = clamp(y + 8, 18, 185);
      paint(held);
      return;
    }
    if (e.pointerType === "touch") return;
    const target = hit(x, y);
    tip.hidden = !target;
    if (!target) return;
    canvas.style.cursor = target.key.startsWith("elf ") ? "grab" : "pointer";
    tip.textContent = target.label;
    tip.style.left = clamp(x / 4, 23, 77) + "%";
    tip.style.top = (y < 38 ? y + 38 : y - 10) / 2.25 + "%";
  }
  canvas.onpointermove = move;
  canvas.onpointerleave = () => (tip.hidden = true);
  canvas.onpointerdown = (e) => {
    if (e.button !== 0 || press) return;
    const p = point(e),
      target = hit(p.x, p.y);
    if (!target) return;
    tip.hidden = true;
    canvas.setPointerCapture(e.pointerId);
    press = { ...p, pointer: e.pointerId, key: target.key };
    if (target.key.startsWith("elf ")) {
      held = {
        id: Number(target.key.slice(4)),
        x: p.x,
        y: p.y + 8,
        angle: 0,
        time: e.timeStamp,
        vx: 0,
        vy: 0,
      };
      canvas.style.cursor = "grabbing";
      paint(held);
    }
  };
  function release() {
    held = null;
    press = null;
    canvas.style.cursor = "pointer";
    paint(null);
  }
  canvas.onlostpointercapture = canvas.onpointercancel = (e) => {
    if (press?.pointer === e.pointerId) release();
  };
  canvas.onpointerup = (e) => {
    if (press?.pointer !== e.pointerId) return;
    const { x, y } = point(e);
    const distance = Math.hypot(x - press.x, y - press.y);
    let key = press.key;
    if (held) {
      const flick = distance > 4 && e.timeStamp - held.time < 120;
      const vx = flick ? held.vx : distance <= 4 ? (x < 200 ? 100 : -100) : 0;
      const vy = flick ? held.vy : distance <= 4 ? -270 : 0;
      key = [
        "throw",
        held.id + 1,
        clamp(x, 5, 395),
        clamp(y + 8, 18, 185),
        clamp(vx, -350, 350),
        clamp(vy, -350, 350),
      ]
        .map((v) => (typeof v === "number" ? Math.round(v) : v))
        .join(" ");
    }
    release();
    send(key);
  };
}
