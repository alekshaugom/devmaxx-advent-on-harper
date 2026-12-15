// A bounded, deterministic 3D layout. Discovery depth defines spherical shells;
// stable IDs define directions, so new pages never rearrange existing pages.
export const DEFAULT_CAMERA = Object.freeze({ yaw: -0.35, pitch: 0.2, zoom: 1 });
export function position3D(node) {
  if (node.id === 0) return { x: 0, y: 0, z: 0 };
  const azimuth = node.id * 2.399963229728653;
  const vertical = 2 * ((node.id * 0.7548776662466927) % 1) - 1;
  const ring = Math.sqrt(1 - vertical * vertical);
  const radius = 125 + Math.min(node.depth, 4) * 66;
  return { x: radius * ring * Math.cos(azimuth), y: radius * vertical, z: radius * ring * Math.sin(azimuth) };
}
export function project3D(point, camera) {
  const cy = Math.cos(camera.yaw), sy = Math.sin(camera.yaw);
  const cp = Math.cos(camera.pitch), sp = Math.sin(camera.pitch);
  const x = point.x * cy + point.z * sy;
  const z = -point.x * sy + point.z * cy;
  const y = point.y * cp - z * sp;
  const depth = point.y * sp + z * cp;
  const perspective = 1000 / (1100 - depth);
  return { x: 450 + x * perspective * camera.zoom, y: 335 + y * perspective * camera.zoom, z: depth, perspective, size: perspective * camera.zoom };
}
export function orbit(camera, dx, dy) {
  return { ...camera, yaw: camera.yaw + dx * 0.008, pitch: Math.max(-Math.PI / 2, Math.min(Math.PI / 2, camera.pitch + dy * 0.008)) };
}
export function zoom(camera, factor) {
  return { ...camera, zoom: Math.max(0.45, Math.min(2.8, camera.zoom * factor)) };
}
