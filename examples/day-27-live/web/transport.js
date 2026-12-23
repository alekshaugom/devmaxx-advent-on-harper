export async function request(q) {
  const r = await fetch("/day/27/api/room", {
    method: "POST",
    body: JSON.stringify(q),
    headers: { "content-type": "application/json" },
    signal: AbortSignal.timeout(6500),
  });
  const data = await r.json();
  if (!r.ok)
    throw Object.assign(Error(data.message || data.title || "Please retry."), {
      validation: r.status === 422,
    });
  return data;
}
export function listen(refresh) {
  const stream = new EventSource("/day/27/api/events/live");
  stream.onmessage = refresh;
}
