import { unpack } from "./generator.js";
const fields = [
  { name: "time", bits: 41, multiplier: 1099511627791n, color: "#8ce7bf" },
  { name: "worker", bits: 10, multiplier: 613n, color: "#edabc7" },
  { name: "sequence", bits: 12, multiplier: 2531n, color: "#bab4ff" },
];
// Multiplication by an odd number modulo 2^n is a bijection, not a lossy hash.
// Every encoded chunk occupies its own radius; its value sets an exact branch length.
export function crystalCode(id) {
  const decoded = unpack(id);
  const raw = [decoded.elapsed, decoded.worker, decoded.sequence];
  return fields.flatMap((field, index) => {
    const mixed =
      (BigInt(raw[index]) * field.multiplier) % (1n << BigInt(field.bits));
    const bits = mixed.toString(2).padStart(field.bits, "0");
    return Array.from({ length: Math.ceil(field.bits / 3) }, (_, i) => ({
      field: field.name,
      color: field.color,
      width: bits.slice(i * 3, i * 3 + 3).length,
      value: parseInt(bits.slice(i * 3, i * 3 + 3), 2),
    }));
  });
}
export function crystalSVG(id, { colored = true, labelled = true } = {}) {
  unpack(id); // Validate before including any input in markup.
  // SVG and falling canvas crystals use the same exact branch coordinates.
  const twigs = crystalBranches(id)
    .map(
      ({ field, color, r, x, y }) =>
        `<path data-field="${field}" d="M0 ${-r}L${x} ${y}M0 ${-r}L-${x} ${y}" stroke="${colored ? color : "#e8fff6"}"/>`,
    )
    .join("");
  const arms = Array.from(
    { length: 6 },
    (_, i) =>
      `<g transform="rotate(${i * 60})"><path d="M0 0V-224" stroke="#8ce7bf" opacity=".45"/>${twigs}</g>`,
  ).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-260 -260 520 520" ${labelled ? `role="img" aria-label="Snowflake for ID ${id}"` : 'aria-hidden="true"'}><title>Snowflake ${id}</title><g fill="none" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${arms}<path d="M0 -14L12.124 -7V7L0 14L-12.124 7V-7Z" stroke="#e8fff6"/></g></svg>`;
}
export function exportSVG(id) {
  const svg = crystalSVG(id);
  return svg.replace(
    "<g fill=",
    '<rect x="-260" y="-260" width="520" height="520" fill="#211d2b"/><g fill=',
  );
}

export function crystalBranches(id) {
  return crystalCode(id).map((chunk, i) => {
    const r = 36 + i * 8,
      length = 8 + chunk.value * 3;
    return {
      ...chunk,
      r,
      x: Number((length * 0.8).toFixed(2)),
      y: Number((-r - length * 0.6).toFixed(2)),
    };
  });
}
// Paint the exact same vectors into a small cached canvas for the snowfall.
export function paintCrystal(ctx, id, size) {
  const branches = crystalBranches(id);
  ctx.save();
  ctx.translate(size / 2, size / 2);
  ctx.scale(size / 520, size / 520);
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (let arm = 0; arm < 6; arm++) {
    ctx.save();
    ctx.rotate((arm * Math.PI) / 3);
    ctx.strokeStyle = "#8ce7bf";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -224);
    ctx.stroke();
    for (const b of branches) {
      ctx.strokeStyle = b.color;
      ctx.beginPath();
      ctx.moveTo(0, -b.r);
      ctx.lineTo(b.x, b.y);
      ctx.moveTo(0, -b.r);
      ctx.lineTo(-b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.strokeStyle = "#e8fff6";
  ctx.beginPath();
  ctx.moveTo(0, -14);
  ctx.lineTo(12.124, -7);
  ctx.lineTo(12.124, 7);
  ctx.lineTo(0, 14);
  ctx.lineTo(-12.124, 7);
  ctx.lineTo(-12.124, -7);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

// Keep the crystal fixed; interpolate only branch endpoints, never its rotation or size.
export function createCrystalRenderer(container) {
  let coordinates = null,
    frame = 0;
  return function render(id, { colored = true, instant = false } = {}) {
    const target = crystalBranches(id);
    cancelAnimationFrame(frame);
    if (!coordinates) {
      container.innerHTML = crystalSVG(id, { colored });
      coordinates = target;
      return;
    }
    const paths = [...container.querySelectorAll("path[data-field]")];
    const start = coordinates.map((b) => ({ ...b }));
    const svg = container.querySelector("svg");
    svg.setAttribute("aria-label", `Snowflake for ID ${id}`);
    svg.querySelector("title").textContent = `Snowflake ${id}`;
    function apply(t) {
      coordinates = target.map((b, i) => ({
        ...b,
        x: Number((start[i].x + (b.x - start[i].x) * t).toFixed(2)),
        y: Number((start[i].y + (b.y - start[i].y) * t).toFixed(2)),
      }));
      paths.forEach((path, index) => {
        const b = coordinates[index % 22];
        path.setAttribute(
          "d",
          `M0 ${-b.r}L${b.x} ${b.y}M0 ${-b.r}L-${b.x} ${b.y}`,
        );
        path.setAttribute("stroke", colored ? b.color : "#e8fff6");
      });
    }
    if (instant || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      apply(1);
      return;
    }
    const began = performance.now();
    function step(now) {
      const progress = Math.min(1, (now - began) / 650);
      apply(progress * progress * (3 - 2 * progress));
      if (progress < 1) frame = requestAnimationFrame(step);
    }
    frame = requestAnimationFrame(step);
  };
}
