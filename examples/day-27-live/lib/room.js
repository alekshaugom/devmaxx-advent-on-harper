import { commandFor, apply } from "./motion.js";
export function initial() {
  return {
    seq: 0,
    messages: [],
    direction: 1,
    origin: 0,
    movedAt: 0,
    effects: {},
    last: null,
  };
}
export function update(room, q, now) {
  if (typeof q.viewer !== "string" || !/^[a-f0-9]{32}$/.test(q.viewer))
    throw new RangeError("Refresh to join.");
  room.effects ??= {};
  room.messages = room.messages.filter((m) => now - m.at < 600000).slice(-60);
  const id = q.viewer;
  const name =
    ["Holly", "Pip", "Juniper", "Spruce", "Cocoa", "Comet", "Ivy", "Mochi"][
      parseInt(id[0], 16) % 8
    ] +
    "-" +
    id.slice(1, 5);
  if (q.text !== undefined) {
    if (typeof q.text !== "string") throw new RangeError("Enter a message.");
    const text = q.text.trim().replace(/\s+/gu, " ");
    if (
      !text ||
      text.length > 140 ||
      /https?:|www\.|[<>\p{Cc}\p{Cf}]/iu.test(text)
    )
      throw new RangeError("Use 1–140 characters without links or markup.");
    const command = commandFor(text);
    if (!command && text.startsWith("!"))
      throw new RangeError("Choose a control below the village.");
    const recent = room.messages.filter(
      (m) => m.id === id && now - m.at < 3000,
    );
    if (
      recent.length >= 10 ||
      (!command && recent.some((m) => !m.command && now - m.at < 800))
    )
      throw new RangeError("Give chat a moment, then try again.");
    if (command) apply(room, command, now);
    room.messages.push({
      seq: ++room.seq,
      id,
      name,
      text: command || text,
      command,
      changed: command ? room.effects[command] != null : undefined,
      at: now,
    });
    room.messages = room.messages.slice(-60);
  }
  return {
    name,
    now,
    movedAt: room.movedAt || 0,
    effects: room.effects,
    direction: room.direction,
    origin: room.origin,
    last: room.last,
    messages: room.messages.map(({ id, ...message }) => message),
  };
}
