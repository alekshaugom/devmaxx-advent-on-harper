export const MAX_BYTES = 65536;
export const TOTAL_BYTES = 100 * 1024 * 1024;
export const MAX_PASTES = 2000;
export const SAMPLE =
  '// Papertrail sample — no credentials\nconst message = "Hello, tomorrow.";\nconsole.log(message);\n';
export function fail(message, statusCode = 400) {
  throw Object.assign(new Error(message), { statusCode });
}
export function validate(value, action) {
  if (!value || typeof value !== "object" || Array.isArray(value))
    fail("Send a JSON object.");
  if (action === "list") {
    if (!Array.isArray(value.links) || value.links.length > 100)
      fail("List up to 100 saved links.");
    return { links: value.links.map((link) => validate(link, "delete")) };
  }
  if (action === "create") {
    if (typeof value.text !== "string" || !value.text.trim())
      fail("Add some text first.");
    if (new TextEncoder().encode(value.text).length > MAX_BYTES)
      fail("Pastes are limited to 64 KiB of UTF-8 text.", 413);
    if (/\u0000/.test(value.text)) fail("Binary content is not supported.");
    if (typeof value.title !== "string" || value.title.length > 80)
      fail("Keep the title within 80 characters.");
    if (![3600, 86400, 604800].includes(value.ttl))
      fail("Choose 1 hour, 1 day, or 7 days.");
    return {
      text: value.text,
      title: value.title.trim() || "Untitled paste",
      ttl: value.ttl,
    };
  }
  if (action === "sample") return {};
  if (!/^[a-f0-9]{32}$/.test(value.id || "")) fail("Invalid paste link.");
  if (action === "delete") {
    if (!/^[a-f0-9]{48}$/.test(value.key || ""))
      fail("A deletion credential is required.", 403);
    return { id: value.id, key: value.key };
  }
  return { id: value.id };
}
export function budgetAllows(bytes, count, incoming) {
  return bytes + incoming <= TOTAL_BYTES && count < MAX_PASTES;
}
