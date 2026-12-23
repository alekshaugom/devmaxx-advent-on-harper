// Independent teaching model, no network requests or writes.
// Each group represents an independent Harper cluster spread across three sites.
export const plans = [
  { clusters: 1, shards: 1, rate: 10 },
  { clusters: 1, shards: 4, rate: 1000 },
  { clusters: 16, shards: 4, rate: 64000 },
];
export function placement(index, id, step = 0) {
  const { clusters, shards, rate } = plans[index];
  // These generated keys contain only printable ASCII. In ordered-binary the
  // bytes of these specific strings are identical to their ASCII bytes.
  const key = "pay-" + id;
  let hash = 2166136261;
  for (const ch of key) hash = Math.imul(hash ^ ch.charCodeAt(0), 16777619);
  const slot = (hash >>> 0) % 1024;
  const shard = slot % shards;
  // Merchant-to-cluster assignment is our application policy.
  const cluster = 7 % clusters;
  const down = step === 1 || step === 2;
  const sites = down ? 2 : 3;
  const total = clusters * shards * 3;
  const available = clusters * shards * sites;
  return {
    key,
    cluster,
    slot,
    shard,
    clusters,
    shards,
    rate,
    down,
    sites,
    total,
    available,
    perNode: rate / available,
    serving: step === 2 ? null : down ? 1 : 0,
  };
}
export function mountScale(root) {
  let index = 1,
    id = 2650,
    step = 0;
  const get = (name) => root.querySelector("#" + name);
  const fmt = (n) => n.toLocaleString("en-US", { maximumFractionDigits: 1 });
  function render() {
    const f = placement(index, id, step);
    const owner = f.cluster + 1;
    const name = "Shard " + (f.shard + 1);
    const sites = ["A", "B", "C"];
    get("fleet").textContent =
      f.clusters +
      " " +
      (f.clusters === 1 ? "cluster" : "clusters") +
      " × " +
      f.shards +
      " " +
      (f.shards === 1 ? "shard" : "shards") +
      " × 3 sites = " +
      f.total +
      " nodes";
    get("paymentKey").textContent = f.key;
    get("placement").textContent =
      "Merchant 7 → Cluster " + owner + " → " + name;
    get("slot").textContent =
      f.shards === 1
        ? "One shard holds every payment in this cluster."
        : "The payment ID maps to slot " +
          f.slot +
          " of 1,024. That slot belongs to " +
          name +
          " in this cluster.";
    get("groups").hidden = f.clusters === 1;
    get("groups").innerHTML = Array.from(
      { length: f.clusters },
      (_, i) =>
        '<span class="' +
        (i === f.cluster ? "chosen" : "") +
        '">' +
        (i + 1) +
        "</span>",
    ).join("");
    get("grid").style.setProperty("--shards", f.shards);
    get("grid").innerHTML =
      "<b>Cluster " +
      owner +
      "</b>" +
      Array.from(
        { length: f.shards },
        (_, i) =>
          '<b class="' +
          (i === f.shard ? "selectedShard" : "") +
          '">Shard ' +
          (i + 1) +
          "</b>",
      ).join("") +
      sites
        .map((site, i) => {
          const lost = f.down && i === 0;
          return (
            "<strong>Site " +
            site +
            "</strong>" +
            Array.from({ length: f.shards }, (_, j) => {
              const holds = j === f.shard;
              const active = holds && i === f.serving;
              const label = lost
                ? "Offline"
                : active
                  ? step === 1
                    ? "Retry"
                    : step === 3
                      ? "Ready"
                      : "Write"
                  : holds
                    ? step === 2
                      ? "Waiting"
                      : "Copy"
                    : "Other";
              return (
                '<span class="machine ' +
                (lost ? "lost" : active ? "chosen" : holds ? "owner" : "") +
                '"><i aria-hidden="true"></i>' +
                label +
                "</span>"
              );
            }).join("")
          );
        })
        .join("");
    get("load").textContent =
      fmt(f.rate) +
      " payments/s ÷ " +
      f.available +
      " reachable nodes ≈ " +
      fmt(f.perNode) +
      " per node per second";
    get("reserve").textContent = f.down
      ? "One site is offline. Each remaining node would need to handle 50% more incoming traffic."
      : "Each site holds a copy of every shard. The highlighted column shows the three nodes assigned to this payment.";
    const [heading, copy, next] = [
      [
        "One payment, three copies",
        "Site A records a successful payment. Sites B and C receive copies. Now suppose the shopper loses the confirmation and Site A goes offline.",
        "Take Site A offline →",
      ],
      [
        "Site B finds the receipt",
        "The router sends the retry to Site B in the same cluster. Here the lock is available and the receipt is current. The app returns it without asking the bank to charge again.",
        "Make the lock unavailable →",
      ],
      [
        "A copy alone isn’t permission to charge",
        "Try the same retry with coordination unavailable. Site B has data, but the app can’t verify the latest decision. It shows “Checking payment” and sends no new charge.",
        "Restore coordination →",
      ],
      [
        "One receipt, one charge",
        "After recovery the app verifies the original payment with the processor. Site A catches up before accepting traffic. Try a different payment ID to see how the shard changes.",
        "Start again",
      ],
    ][step];
    get("eventTitle").textContent = heading;
    get("eventText").textContent = copy;
    get("scaleAction").textContent = next;
    get("samplePayment").textContent = id === 2653 ? "First ID ↺" : "Next ID →";
  }
  get("plan").onchange = (e) => {
    index = Number(e.target.value);
    render();
  };
  get("samplePayment").onclick = () => {
    id = id === 2653 ? 2650 : id + 1;
    step = 0;
    render();
  };
  get("scaleAction").onclick = () => {
    step = (step + 1) % 4;
    render();
  };
  render();
}
