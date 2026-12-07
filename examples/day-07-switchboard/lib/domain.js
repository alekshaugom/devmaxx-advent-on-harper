export const TTL = 24 * 60 * 60 * 1000;
export const MESSAGE_CAP = 200;
export function fail(message, statusCode = 400) {
  throw Object.assign(new Error(message), { statusCode });
}
export function roleOf(role) {
  if (!["customer", "support"].includes(role)) fail("Choose a chat side.");
  return role;
}
export function active(room, now = Date.now()) {
  return !!room && room.expiresAt > now;
}
export function messageInput(input) {
  if (typeof input.id !== "string" || !/^[a-f0-9-]{36}$/.test(input.id))
    fail("A valid message identifier is required.");
  if (
    typeof input.text !== "string" ||
    !input.text.trim() ||
    Buffer.byteLength(input.text, "utf8") > 2000
  )
    fail("Write a message of up to 2,000 UTF-8 bytes.");
  return { id: input.id, text: input.text.trim() };
}
export function append(room, role, input, now = Date.now()) {
  const value = messageInput(input);
  const existing = room.messages.find(
    (m) => m.id === value.id && m.role === role,
  );
  if (existing) {
    if (existing.text !== value.text)
      fail("This message identifier was already used.", 409);
    return existing;
  }
  if (room.ended) fail("This conversation has ended.", 409);
  if (room.messages.length >= MESSAGE_CAP)
    fail(
      "This demo holds 200 messages. End and delete it to start again.",
      429,
    );
  const minute = Math.floor(now / 60000);
  room.rate ||= {};
  const meter =
    room.rate[role]?.minute === minute ? room.rate[role] : { minute, count: 0 };
  if (meter.count >= 30) fail("Please wait before sending more messages.", 429);
  meter.count++;
  room.rate[role] = meter;
  const message = { ...value, role, seq: room.messages.length + 1, at: now };
  room.messages.push(message);
  room.expiresAt = now + TTL;
  return message;
}
