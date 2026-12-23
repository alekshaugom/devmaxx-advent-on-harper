import { CATALOG } from "../examples/day-15-christmas-market/lib/domain.js";

// Share the gift shop's artwork and price list without a second catalogue.
export function villageShop(html, market) {
  const start = market.indexOf('<symbol id="art-house"');
  if (start < 0) throw Error("Missing gift artwork");
  const defs = market.slice(start, market.lastIndexOf("</defs>"));
  const gifts = CATALOG.map(
    ({ icon, name, price, id }) =>
      `<a class="offer" href="/day/23/#gift-${id}" data-gift="${id}" data-price="${price}">
      <svg aria-hidden="true"><use href="#art-${icon}"/></svg>
      <div><strong>${name}</strong><span>${price / 100} SB · Santa &amp; Co. ↗</span><b></b></div>
    </a>`,
  ).join("");
  return html
    .replace(
      "<!--gift-art-->",
      `<svg width="0" height="0" aria-hidden="true" class="art-library"><defs>${defs}</defs></svg>`,
    )
    .replace("<!--gifts-->", gifts);
}
