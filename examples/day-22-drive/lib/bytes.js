export async function digest(bytes) {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(hash, (n) => n.toString(16).padStart(2, "0")).join("");
}
export function from64(value) {
  try {
    return Uint8Array.from(atob(value), (ch) => ch.charCodeAt(0));
  } catch {
    throw new RangeError("Invalid bytes.");
  }
}
export function to64(bytes) {
  return btoa(String.fromCharCode(...bytes));
}
