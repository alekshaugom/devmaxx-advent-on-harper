import zones from "./zones.js";
import lookup from "./lookup.js";
import { stops, epoch } from "./time.js";
const names = {
  St_Johns: "St. John’s",
  Sao_Paulo: "São Paulo",
  Bogota: "Bogotá",
  Reykjavik: "Reykjavík",
  Kiev: "Kyiv",
  Mexico_City: "Mexico City",
  Puerto_Rico: "San Juan",
  Fiji: "Suva",
  Marquesas: "Marquesas",
  Chatham: "Chatham Islands",
  Cape_Verde: "Praia",
  Noronha: "Fernando de Noronha",
};
const label = (zone) =>
  names[zone.split("/").at(-1)] || zone.split("/").at(-1).replaceAll("_", " ");
const offsets = new Map();
export function midnight(zone) {
  if (offsets.has(zone)) return offsets.get(zone);
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: zone,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
  });
  const parts = Object.fromEntries(
    fmt.formatToParts(epoch).map((p) => [p.type, Number(p.value)]),
  );
  const at =
    2 * epoch -
    Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute);
  offsets.set(zone, at);
  return at;
}
export function utcOffset(at) {
  const minutes = Math.round((epoch - at) / 60000);
  return (
    "UTC" +
    (minutes < 0 ? "−" : "+") +
    String(Math.floor(Math.abs(minutes) / 60)).padStart(2, "0") +
    ":" +
    String(Math.abs(minutes) % 60).padStart(2, "0")
  );
}
const extra = [
  ["Seattle", 47.61, -122.33],
  ["San Francisco", 37.77, -122.42],
  ["San Diego", 32.72, -117.16],
  ["Portland", 45.52, -122.68],
  ["Las Vegas", 36.17, -115.14],
  ["Salt Lake City", 40.76, -111.89],
  ["Albuquerque", 35.08, -106.65],
  ["Dallas", 32.78, -96.8],
  ["Austin", 30.27, -97.74],
  ["Houston", 29.76, -95.37],
  ["New Orleans", 29.95, -90.07],
  ["Atlanta", 33.75, -84.39],
  ["Miami", 25.76, -80.19],
  ["Orlando", 28.54, -81.38],
  ["Charlotte", 35.23, -80.84],
  ["Nashville", 36.16, -86.78],
  ["Boston", 42.36, -71.06],
  ["Philadelphia", 39.95, -75.16],
  ["Washington DC", 38.91, -77.04],
  ["Minneapolis", 44.98, -93.27],
  ["Kansas City", 39.1, -94.58],
  ["St. Louis", 38.63, -90.2],
  ["Pittsburgh", 40.44, -80],
  ["Calgary", 51.05, -114.07],
  ["Ottawa", 45.42, -75.7],
  ["Montréal", 45.5, -73.57],
  ["Québec City", 46.81, -71.21],
  ["Guadalajara", 20.67, -103.35],
  ["Brasília", -15.79, -47.88],
  ["Rio de Janeiro", -22.91, -43.17],
  ["Medellín", 6.24, -75.58],
  ["Cusco", -13.53, -71.97],
  ["Manchester", 53.48, -2.24],
  ["Edinburgh", 55.95, -3.19],
  ["Glasgow", 55.86, -4.25],
  ["Belfast", 54.6, -5.93],
  ["Barcelona", 41.39, 2.17],
  ["Milan", 45.46, 9.19],
  ["Naples", 40.85, 14.27],
  ["Munich", 48.14, 11.58],
  ["Hamburg", 53.55, 10],
  ["Frankfurt", 50.11, 8.68],
  ["Geneva", 46.2, 6.14],
  ["Lyon", 45.76, 4.84],
  ["Marseille", 43.3, 5.37],
  ["Bergen", 60.39, 5.32],
  ["Tromsø", 69.65, 18.96],
  ["Gothenburg", 57.71, 11.97],
  ["Saint Petersburg", 59.93, 30.33],
  ["Ankara", 39.93, 32.86],
  ["Cape Town", -33.92, 18.42],
  ["Durban", -29.86, 31.02],
  ["Abuja", 9.08, 7.4],
  ["Alexandria", 31.2, 29.92],
  ["Marrakesh", 31.63, -8],
  ["Mombasa", -4.04, 39.67],
  ["Tel Aviv", 32.08, 34.78],
  ["Abu Dhabi", 24.45, 54.38],
  ["Jeddah", 21.54, 39.17],
  ["Mumbai", 19.08, 72.88],
  ["New Delhi", 28.61, 77.21],
  ["Bengaluru", 12.97, 77.59],
  ["Chennai", 13.08, 80.27],
  ["Hyderabad", 17.39, 78.49],
  ["Lahore", 31.52, 74.36],
  ["Beijing", 39.9, 116.4],
  ["Shenzhen", 22.54, 114.06, "Asia/Shanghai"],
  ["Chengdu", 30.57, 104.07],
  ["Guangzhou", 23.13, 113.26],
  ["Wuhan", 30.59, 114.3],
  ["Osaka", 34.69, 135.5],
  ["Sapporo", 43.06, 141.35],
  ["Kyoto", 35.01, 135.77],
  ["Busan", 35.18, 129.08],
  ["Hanoi", 21.03, 105.85],
  ["Denpasar", -8.65, 115.22],
  ["Cebu", 10.32, 123.89],
  ["Wellington", -41.29, 174.78],
  ["Christchurch", -43.53, 172.64],
  ["Canberra", -35.28, 149.13],
  ["Cairns", -16.92, 145.77],
];
export const cities = [];
for (const [zone, lat, lon] of zones) {
  try {
    cities.push({
      name:
        zone === "America/Argentina/San_Juan"
          ? "San Juan, Argentina"
          : label(zone),
      zone,
      lat,
      lon,
      at: midnight(zone),
    });
  } catch {
    /* Unsupported by this browser's time zone database. */
  }
}
for (const [name, lat, lon, zone = lookup(lat, lon)] of extra) {
  try {
    cities.push({ name, lat, lon, zone, at: midnight(zone) });
  } catch {}
}
for (const stop of stops)
  if (!cities.some((c) => c.name === stop.name)) cities.push(stop);
cities.sort((a, b) => a.name.localeCompare(b.name));
const aliases = {
  "Asia/Calcutta": "Asia/Kolkata",
  "Asia/Katmandu": "Asia/Kathmandu",
  "Europe/Kiev": "Europe/Kyiv",
  "America/Godthab": "America/Nuuk",
  "Asia/Rangoon": "Asia/Yangon",
  "Asia/Saigon": "Asia/Ho_Chi_Minh",
};
export function localPlace(
  zone = Intl.DateTimeFormat().resolvedOptions().timeZone,
  at = new Date(2027, 0, 1).getTime(),
) {
  zone = aliases[zone] || zone;
  const city =
    cities.find((s) => s.zone === zone && s.name === label(zone)) ||
    cities.find((s) => s.zone === zone);
  return {
    ...city,
    name: city?.name || utcOffset(at),
    zone,
    at,
    lat: city?.lat ?? 0,
    lon: city?.lon ?? (epoch - at) / 240000,
  };
}
export function pointPlace(lat, lon) {
  const zone = lookup(lat, lon);
  try {
    const at = midnight(zone);
    return {
      name: zone.startsWith("Etc/") ? utcOffset(at) : label(zone),
      zone,
      lat,
      lon,
      at,
      approx: true,
    };
  } catch {
    const at = epoch - Math.round(lon / 15) * 3600000;
    return {
      name: utcOffset(at),
      zone: utcOffset(at),
      lat,
      lon,
      at,
      approx: true,
    };
  }
}
