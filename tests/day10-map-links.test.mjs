import test from "node:test";
import assert from "node:assert/strict";
import { riverMapLinks } from "../examples/day-10-river-atlas/web/map-links.js";

const southPlatte = {
  status: "derived",
  upstreamLat: 39.0110278728,
  upstreamLon: -105.7402662796,
  downstreamLat: 41.1158072028,
  downstreamLon: -100.6800244208,
};
test("area link contains both South Platte endpoints and marks its mouth", () => {
  const links = riverMapLinks(southPlatte);
  const p = new URL(links.area).searchParams;
  for (const prefix of ["upstream", "downstream"]) {
    assert.ok(+p.get("minlat") < southPlatte[prefix + "Lat"]);
    assert.ok(+p.get("maxlat") > southPlatte[prefix + "Lat"]);
    assert.ok(+p.get("minlon") < southPlatte[prefix + "Lon"]);
    assert.ok(+p.get("maxlon") > southPlatte[prefix + "Lon"]);
  }
  assert.equal(+p.get("mlat"), southPlatte.downstreamLat);
  assert.equal(+p.get("mlon"), southPlatte.downstreamLon);
  const mouth = new URL(links.mouth);
  assert.equal(mouth.pathname, "/maps/search/");
  assert.equal(
    mouth.searchParams.get("query"),
    `${southPlatte.downstreamLat},${southPlatte.downstreamLon}`,
  );
});
test("unresolved and invalid coordinates cannot produce endpoint links", () => {
  for (const g of [
    null,
    {},
    { ...southPlatte, status: "unresolved" },
    { ...southPlatte, upstreamLat: null },
    { ...southPlatte, downstreamLon: NaN },
    { ...southPlatte, upstreamLat: 100 },
  ])
    assert.equal(riverMapLinks(g), null);
});
test("tiny rivers get padding and date-line rivers retain only the mouth link", () => {
  const p = new URL(
    riverMapLinks({
      ...southPlatte,
      upstreamLat: 41.1158072,
      upstreamLon: -100.6800244,
    }).area,
  ).searchParams;
  assert.ok(+p.get("maxlat") - +p.get("minlat") >= 0.02);
  const crossed = riverMapLinks({
    ...southPlatte,
    upstreamLon: 179.9,
    downstreamLon: -179.9,
  });
  assert.equal(crossed.area, null);
  assert.ok(crossed.mouth);
});
