(() => {
  const day = Number(location.pathname.split("/")[2]);
  if (!(day >= 1 && day <= 31 && day !== 20) || !globalThis.crypto?.randomUUID) return;
  const tab = crypto.randomUUID().replaceAll("-", "");
  let last = 0;
  function ping(action) {
    if (document.hidden || (!action && Date.now() - last < 10000)) return;
    last = Date.now();
    fetch("/day/20/api/presence", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tab, day, action }),
      signal: AbortSignal.timeout(5000),
    }).catch(() => {});
  }
  globalThis.adventPulse = (action) => ping(action);
  document.addEventListener("visibilitychange", () => ping());
  setInterval(ping, 25000);
  ping();
})();
