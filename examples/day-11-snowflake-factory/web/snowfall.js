import { paintCrystal, crystalSVG } from "./crystal.js";
import { unpack } from "./generator.js";
// A bounded visual replay of actual returned IDs. Animation speed is not generation speed.
export function createSnowfall(onInspect) {
  const $ = (s) => document.querySelector(s),
    dialog = $("#snow-dialog"),
    canvas = $("#snow-canvas"),
    ctx = canvas.getContext("2d");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let ids = [],
    particles = [],
    spawned = 0,
    landed = 0,
    selected = null,
    raf = 0,
    last = 0,
    accumulator = 0,
    paused = false,
    width = 1,
    height = 1,
    pick = 0,
    lastCount = -1;
  function bitmap(id) {
    const image = document.createElement("canvas");
    image.width = image.height = 144;
    paintCrystal(image.getContext("2d"), id, 144);
    return image;
  }
  function resize() {
    const rect = canvas.getBoundingClientRect();
    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);
    const ratio = Math.min(devicePixelRatio || 1, 2);
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (dialog.open) render();
  }
  function counter() {
    if (lastCount === landed) return;
    lastCount = landed;
    $("#snow-progress").textContent = reduced.matches
      ? `${ids.length} IDs generated · still preview of ${Math.min(ids.length, 18)}`
      : `${landed} / ${ids.length} snowflakes landed`;
  }
  function spawn(index, still = false) {
    const id = ids[index],
      worker = unpack(id).worker,
      lane = worker % 3;
    const size = still ? Math.min(68, width / 7) : 36 + ((index * 17) % 48);
    return {
      id,
      image: bitmap(id),
      lane,
      spread: Number((BigInt(id) * 2654435761n) & 0xffffffffn) / 4294967296,
      size,
      x: ((lane + (0.15 + ((index * 37) % 70) / 100)) * width) / 3,
      y: still ? 65 + (Math.floor(index / 6) * (height - 95)) / 3 : -size,
      age: 0,
      duration: 2400 + ((index * 71) % 800),
      angle: index * 0.47,
    };
  }
  function render() {
    ctx.clearRect(0, 0, width, height);
    ctx.strokeStyle = "#8ce7bf18";
    ctx.setLineDash([3, 7]);
    for (let i = 1; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo((width * i) / 3, 0);
      ctx.lineTo((width * i) / 3, height);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    for (const p of particles) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.drawImage(p.image, -p.size / 2, -p.size / 2, p.size, p.size);
      ctx.restore();
    }
    counter();
  }
  function frame(now) {
    raf = 0;
    if (!dialog.open || paused || document.hidden || reduced.matches) return;
    const dt = last ? Math.min(now - last, 80) : 0;
    last = now;
    accumulator += dt;
    while (accumulator >= 40 && spawned < ids.length && particles.length < 80) {
      particles.push(spawn(spawned++));
      accumulator -= 40;
    }
    if (particles.length >= 80) accumulator = 0;
    for (const p of particles) {
      p.age += dt;
      p.y = -p.size + (height + p.size * 2) * (p.age / p.duration);
      p.x =
        ((p.lane + 0.1 + p.spread * 0.8) * width) / 3 +
        Math.sin(p.age / 700 + p.angle) * 12;
      p.angle += dt * 0.00012;
    }
    const alive = [];
    for (const p of particles) {
      if (p.y > height + p.size) landed++;
      else alive.push(p);
    }
    particles = alive;
    render();
    if (spawned < ids.length || particles.length)
      raf = requestAnimationFrame(frame);
    else {
      $("#snow-pause").disabled = true;
      $("#snow-progress").textContent =
        `All ${ids.length} snowflakes landed. Every one came from this batch.`;
    }
  }
  function schedule() {
    cancelAnimationFrame(raf);
    raf = 0;
    last = 0;
    if (dialog.open && !paused && !reduced.matches && !document.hidden)
      raf = requestAnimationFrame(frame);
  }
  function pause(value) {
    paused = value;
    $("#snow-pause").textContent = paused ? "Resume snow" : "Pause snow";
    schedule();
  }
  function replay() {
    cancelAnimationFrame(raf);
    particles = [];
    spawned = landed = 0;
    lastCount = -1;
    accumulator = 40;
    selected = null;
    pick = 0;
    $("#snow-caught").hidden = true;
    $("#snow-pause").disabled = reduced.matches;
    $("#snow-pause").textContent = "Pause snow";
    paused = false;
    $(".snow-hint").textContent = reduced.matches
      ? "Reduced motion: a still collection. Pick a snowflake to explore its ID."
      : "Each crystal is one real ID. Click a falling snowflake to catch it.";
    if (reduced.matches) {
      particles = ids.slice(0, 18).map((_, i) => {
        const p = spawn(i, true);
        p.x = (((i % 6) + 0.5) * width) / 6;
        return p;
      });
      render();
    } else {
      render();
      schedule();
    }
  }
  function catchId(id) {
    selected = id;
    pause(true);
    const p = unpack(id);
    $("#caught-crystal").innerHTML = crystalSVG(id);
    $("#caught-id").textContent = id;
    $("#caught-parts").textContent =
      `Worker ${p.worker} · sequence ${p.sequence} · ${new Date(p.timestamp).toISOString()}`;
    $("#snow-caught").hidden = false;
    $("#snow-inspect").focus({ preventScroll: true });
  }
  $("#snow-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => {
    cancelAnimationFrame(raf);
    raf = 0;
    particles = [];
    ids = [];
    selected = null;
  });
  $("#snow-pause").addEventListener("click", () => pause(!paused));
  $("#snow-replay").addEventListener("click", replay);
  $("#snow-pick").addEventListener("click", () => {
    if (ids.length) catchId(ids[pick++ % ids.length]);
  });
  $("#snow-inspect").addEventListener("click", () => {
    const id = selected;
    if (!id) return;
    dialog.close();
    onInspect(id);
  });
  canvas.addEventListener("click", (event) => {
    const rect = canvas.getBoundingClientRect(),
      x = event.clientX - rect.left,
      y = event.clientY - rect.top;
    const hit = [...particles]
      .reverse()
      .find((p) => Math.hypot(p.x - x, p.y - y) < Math.max(20, p.size * 0.6));
    if (hit) catchId(hit.id);
  });
  document.addEventListener("visibilitychange", schedule);
  reduced.addEventListener("change", () => {
    if (dialog.open) replay();
  });
  new ResizeObserver(resize).observe(canvas);
  return {
    open(batch) {
      ids = [...batch].sort(
        (a, b) =>
          unpack(a).sequence - unpack(b).sequence ||
          unpack(a).worker - unpack(b).worker,
      );
      $("#snow-summary").textContent =
        `${ids.length} IDs generated on Harper · ${new Set(ids).size === ids.length ? "no duplicates in this batch" : "duplicates detected"}. The snowfall is a visual replay.`;
      dialog.showModal();
      resize();
      replay();
      $("#snow-pause").focus({ preventScroll: true });
    },
  };
}
