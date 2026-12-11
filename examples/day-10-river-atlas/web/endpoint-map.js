// Leaflet is vendored locally. Only the visible OSM tiles leave the browser.
export function renderEndpointMap(host, points) {
  const container = document.createElement("div");
  container.className = "endpoint-map";
  container.setAttribute("role", "region");
  container.setAttribute("aria-label", "River start and mouth map");
  host.append(container);
  const map = L.map(container, { scrollWheelZoom: false });
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    referrerPolicy: "strict-origin",
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>',
  }).addTo(map);
  // Keep antimeridian endpoints together instead of fitting almost the entire world.
  const crossesDateline =
    Math.max(...points.map((p) => p.lon)) -
      Math.min(...points.map((p) => p.lon)) >
    180;
  const position = (p) => [
    p.lat,
    crossesDateline && p.lon < 0 ? p.lon + 360 : p.lon,
  ];
  points.forEach((point) => {
    const isStart = point.role === "start";
    const label = point.label;
    L.marker(position(point), {
      title: label,
      alt: label,
      icon: L.divIcon({
        className:
          "river-endpoint " + (isStart ? "river-start" : "river-mouth"),
        html: isStart ? "S" : "E",
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      }),
    })
      .addTo(map)
      .bindTooltip(label, {
        permanent: true,
        direction: isStart ? "top" : "bottom",
        offset: [0, isStart ? -14 : 14],
      });
  });
  map.fitBounds(points.map(position), { padding: [70, 65], maxZoom: 14 });
  const resize = new ResizeObserver(() => map.invalidateSize());
  resize.observe(container);
  return () => {
    resize.disconnect();
    map.remove();
  };
}
