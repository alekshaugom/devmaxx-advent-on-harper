// Use established river coordinates only; directory reference points are not endpoints.
export function riverMapLinks(geometry) {
  if (geometry?.status !== "derived") return null;
  const {
    upstreamLat: a,
    upstreamLon: b,
    downstreamLat: c,
    downstreamLon: d,
  } = geometry;
  if (
    ![a, b, c, d].every(Number.isFinite) ||
    Math.abs(a) > 90 ||
    Math.abs(c) > 90 ||
    Math.abs(b) > 180 ||
    Math.abs(d) > 180
  )
    return null;
  const mouth = new URL("https://www.google.com/maps/search/");
  mouth.search = new URLSearchParams({ api: "1", query: `${c},${d}` });
  // Avoid a misleading near-global rectangle for rivers crossing the date line.
  if (Math.abs(b - d) > 180) return { area: null, mouth: mouth.href };
  const latPad = Math.max(Math.abs(a - c) * 0.12, 0.01);
  const lonPad = Math.max(Math.abs(b - d) * 0.12, 0.01);
  const area = new URL("https://www.openstreetmap.org/");
  area.search = new URLSearchParams({
    minlat: String(Math.max(-90, Math.min(a, c) - latPad)),
    minlon: String(Math.max(-180, Math.min(b, d) - lonPad)),
    maxlat: String(Math.min(90, Math.max(a, c) + latPad)),
    maxlon: String(Math.min(180, Math.max(b, d) + lonPad)),
    mlat: String(c),
    mlon: String(d),
  });
  return { area: area.href, mouth: mouth.href };
}

// Geometry verification and published endpoint availability are separate evidence tracks.
export function riverEndpointMarkers(row) {
  const valid = (lat, lon) =>
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lon) <= 180;
  const g = row.geometry || {};
  if (
    g.status === "derived" &&
    valid(g.upstreamLat, g.upstreamLon) &&
    valid(g.downstreamLat, g.downstreamLon)
  )
    return [
      {
        lat: g.upstreamLat,
        lon: g.upstreamLon,
        role: "start",
        label: "Start (approx.)",
        basis: "geometry",
      },
      {
        lat: g.downstreamLat,
        lon: g.downstreamLon,
        role: "end",
        label: "End / mouth",
        basis: "geometry",
      },
    ];
  const e = row.endpoint || {};
  if (!["both", "sourceOnly", "mouthOnly"].includes(e.status)) return [];
  return [
    {
      lat: e.sourceLat,
      lon: e.sourceLon,
      role: "start",
      label: "Start (reported)",
      basis: "reported",
    },
    {
      lat: e.mouthLat,
      lon: e.mouthLon,
      role: "end",
      label: "End / mouth (reported)",
      basis: "reported",
    },
  ].filter((p) => valid(p.lat, p.lon));
}

export function riverMapView(row) {
  const endpoints = riverEndpointMarkers(row);
  if (endpoints.length) {
    const reported = endpoints[0].basis === "reported";
    const lats = endpoints.map((p) => p.lat),
      lons = endpoints.map((p) => p.lon);
    const url = new URL("https://www.openstreetmap.org/export/embed.html");
    url.search = new URLSearchParams({
      bbox: [
        Math.min(...lons) - 0.01,
        Math.min(...lats) - 0.01,
        Math.max(...lons) + 0.01,
        Math.max(...lats) + 0.01,
      ].join(","),
      layer: "mapnik",
      marker: `${endpoints.at(-1).lat},${endpoints.at(-1).lon}`,
    });
    const missing =
      endpoints.length === 1
        ? endpoints[0].role === "start"
          ? " Only the start is available; the mouth is not supplied."
          : " Only the mouth is available; the start is not supplied."
        : "";
    return {
      url: url.href,
      endpoints,
      label: "River endpoint map",
      caption:
        (reported
          ? "Reported coordinates · S marks the reported start; E marks the reported mouth. These coordinates may describe a section; the whole-river extent remains unresolved."
          : "S marks the approximate upstream start; E marks the river mouth.") +
        missing +
        " No connecting river route is drawn.",
    };
  }
  let bounds, marker, label, caption;
  if (
    row.overview &&
    [
      row.overview.west,
      row.overview.south,
      row.overview.east,
      row.overview.north,
    ].every(Number.isFinite) &&
    row.overview.west >= -180 &&
    row.overview.east <= 180 &&
    row.overview.south >= -85 &&
    row.overview.north <= 85 &&
    row.overview.west < row.overview.east &&
    row.overview.south < row.overview.north
  ) {
    const o = row.overview;
    const x = Math.max((o.east - o.west) * 0.12, 0.01),
      y = Math.max((o.north - o.south) * 0.12, 0.2);
    bounds = [
      Math.max(-180, o.west - x),
      Math.max(-85, o.south - y),
      Math.min(180, o.east + x),
      Math.min(85, o.north + y),
    ];
    label = "Parent river overview";
    caption =
      row.name +
      " overview, including its grouped channels and sections. " +
      (row.overviewBasis === "national_geometry"
        ? "Bounds cover the grouped national mapped sections; a verified whole-river endpoint pair remains unresolved. "
        : "Bounds use published source/mouth coordinates; the continuous river geometry remains unresolved. ") +
      "No connecting route is drawn.";
  } else {
    const { lat, lon } = row;
    if (
      ![lat, lon].every(Number.isFinite) ||
      Math.abs(lat) > 85 ||
      Math.abs(lon) > 180
    )
      return null;
    bounds = [
      Math.max(-180, lon - 0.2),
      Math.max(-85, lat - 0.15),
      Math.min(180, lon + 0.2),
      Math.min(85, lat + 0.15),
    ];
    marker = `${lat},${lon}`;
    label = "Reference location";
    caption =
      "Reference location only · This pin comes from the directory record. It is not a verified source or mouth, and does not show the river’s full extent.";
  }
  const url = new URL("https://www.openstreetmap.org/export/embed.html");
  url.search = new URLSearchParams({
    bbox: bounds.join(","),
    layer: "mapnik",
    ...(marker ? { marker } : {}),
  });
  return { url: url.href, label, caption };
}
