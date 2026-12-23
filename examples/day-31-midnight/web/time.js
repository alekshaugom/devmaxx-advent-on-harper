// One representative per inhabited midnight, east to west. Minutes east of UTC on Jan 1 2027.
export const epoch = Date.UTC(2027, 0, 1);
export const stops = [
  ["Kiritimati", "Pacific/Kiritimati", 2, -157.4, 840],
  ["Chatham Islands", "Pacific/Chatham", -44, -176.5, 825],
  ["Auckland", "Pacific/Auckland", -36.85, 174.8, 780],
  ["Suva", "Pacific/Fiji", -18, 178, 720],
  ["Sydney", "Australia/Sydney", -34, 151, 660],
  ["Adelaide", "Australia/Adelaide", -35, 139, 630],
  ["Brisbane", "Australia/Brisbane", -27, 153, 600],
  ["Darwin", "Australia/Darwin", -12, 131, 570],
  ["Tokyo", "Asia/Tokyo", 36, 140, 540],
  ["Eucla", "Australia/Eucla", -32, 129, 525],
  ["Singapore", "Asia/Singapore", 1, 104, 480],
  ["Bangkok", "Asia/Bangkok", 14, 101, 420],
  ["Yangon", "Asia/Yangon", 17, 96, 390],
  ["Dhaka", "Asia/Dhaka", 24, 90, 360],
  ["Kathmandu", "Asia/Kathmandu", 28, 85, 345],
  ["Mumbai", "Asia/Kolkata", 19, 73, 330],
  ["Karachi", "Asia/Karachi", 25, 67, 300],
  ["Kabul", "Asia/Kabul", 35, 69, 270],
  ["Dubai", "Asia/Dubai", 25, 55, 240],
  ["Tehran", "Asia/Tehran", 36, 51, 210],
  ["Nairobi", "Africa/Nairobi", -1, 37, 180],
  ["Cairo", "Africa/Cairo", 30, 31, 120],
  ["Paris", "Europe/Paris", 49, 2, 60],
  ["London", "Europe/London", 51, 0, 0],
  ["Praia", "Atlantic/Cape_Verde", 15, -23, -60],
  ["Fernando de Noronha", "America/Noronha", -4, -32, -120],
  ["Rio de Janeiro", "America/Sao_Paulo", -23, -43, -180],
  ["St. John’s", "America/St_Johns", 48, -53, -210],
  ["San Juan", "America/Puerto_Rico", 18, -66, -240],
  ["New York", "America/New_York", 41, -74, -300],
  ["Chicago", "America/Chicago", 42, -88, -360],
  ["Denver", "America/Denver", 40, -105, -420],
  ["Los Angeles", "America/Los_Angeles", 34, -118, -480],
  ["Anchorage", "America/Anchorage", 61, -150, -540],
  ["Marquesas", "Pacific/Marquesas", -9, -140, -570],
  ["Honolulu", "Pacific/Honolulu", 21, -158, -600],
  ["Pago Pago", "Pacific/Pago_Pago", -14, -171, -660],
].map(([name, zone, lat, lon, offset]) => ({
  name,
  zone,
  lat,
  lon,
  at: epoch - offset * 60000,
}));
export const start = stops[0].at - 1800000,
  end = stops.at(-1).at;
export const replay = (elapsed) =>
  start + (end - start) * Math.min(1, elapsed / 60000);
export function estimate(samples) {
  const best = samples.reduce((a, b) => (a.rtt < b.rtt ? a : b));
  return best.server + best.rtt / 2 - best.received;
}

// Hold the crossing briefly before the camera continues. Even the closest
// replay stops (15 minutes apart) get time for a countdown and a celebration.
export function routeState(now, replaying) {
  const count = stops.filter((stop) => stop.at <= now).length;
  const last = stops[count - 1],
    upcoming = stops[count];
  const hold =
    replaying && last
      ? Math.min(
          ((end - start) * 1100) / 60000,
          ((upcoming?.at ?? Infinity) - last.at) * 0.65,
        )
      : 4000;
  const celebrating = !!last && now - last.at < hold;
  const current = celebrating || !upcoming ? count - 1 : count;
  return {
    count,
    celebrating,
    current,
    first: Math.min(current, stops.length - 6),
  };
}
