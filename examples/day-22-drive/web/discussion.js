// Used by the local preview and by localhost during a rolling upgrade only.
export function tabRoom(id, viewer) {
  const key = "north-pole:sheet:" + id;
  const room = new BroadcastChannel(key),
    seen = new Map();
  const name = "Elf " + viewer.slice(0, 4);
  room.onmessage = ({ data }) => {
    if (data.viewer && typeof data.cell === "string")
      seen.set(data.viewer, { ...data, time: Date.now() });
  };
  function snapshot(cell) {
    const me = { viewer, name, cell };
    room.postMessage(me);
    for (const [id, p] of seen) if (Date.now() - p.time > 8000) seen.delete(id);
    return {
      peers: [me, ...seen.values()],
      comments: JSON.parse(localStorage.getItem(key) || "[]"),
    };
  }
  function write(action, q) {
    return navigator.locks.request(key, () => {
      const comments = snapshot(q.cell || "A1").comments;
      const thread = comments.find((t) => t.id === q.thread);
      if (action === "resolve") thread.resolved = !thread.resolved;
      else {
        const note = { author: name, time: Date.now(), text: q.text };
        if (thread) {
          thread.notes.push(note);
          thread.resolved = false;
        } else
          comments.unshift({
            id: crypto.randomUUID(),
            cell: q.cell,
            notes: [note],
            resolved: false,
          });
      }
      localStorage.setItem(key, JSON.stringify(comments));
      return { comments };
    });
  }
  return { snapshot, write };
}
