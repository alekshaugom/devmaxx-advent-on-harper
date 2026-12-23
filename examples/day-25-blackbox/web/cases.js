export const cases = [
  {
    title: "The Santa Bucks blackout",
    short: "Blackout",
    brief:
      "“My mittens went through. My brother tried the same checkout and got nothing.” Why are only some shoppers affected?",
    events: [
      "West still answers health checks.",
      "Pip · Three of ten checkouts failed.",
      "Backup traffic is still zero.",
      "West switch isolated. Traffic restored.",
    ],
    cause: [
      "The store sold out of mittens",
      "A West switch passed health checks but dropped traffic",
      "Both regions lost power",
    ],
    why: [
      "Stock checks never rejected an order.",
      "The backup stayed idle because the primary still answered its heartbeat.",
      "Central continued processing five orders a second.",
    ],
    answer: 1,
    fix: [
      "Route around West when purchases fail",
      "Double the stock",
      "Speed up packing",
    ],
    best: 0,
    learn:
      "Check successful purchases alongside device health. In this replay Central can absorb every West order.",
    source: "Visa Europe · June 2018",
    history:
      "A partial switch failure prevented the backup from taking over. Visa reported that about 9% of first attempts in the UK failed during the disruption.",
    url: "https://www.parliament.uk/globalassets/documents/commons-committees/treasury/Correspondence/2017-19/visa-response-150618.pdf",
  },
  {
    title: "The elf who deleted Christmas",
    short: "Missing gifts",
    brief:
      "“The receipts look fine. The loading dock is buried.” Find out why the workshop fell behind during routine maintenance.",
    events: [
      "Maintenance request · retire 1 packing lane.",
      "Holly · Only two lanes reporting in.",
      "Sleigh crew waiting for packed boxes.",
      "Eight lanes restored. Backlog draining.",
    ],
    cause: [
      "A maintenance command removed eight lanes",
      "Shoppers doubled their order rate",
      "The bank declined every purchase",
    ],
    why: [
      "Only two of ten lanes survived the maintenance command. Each can pack two gifts per second.",
      "Intake held steady at ten orders per second.",
      "All 750 purchases have receipts.",
    ],
    answer: 0,
    fix: [
      "Increase checkout retries",
      "Add another sleigh",
      "Reject changes that remove too many lanes",
    ],
    best: 2,
    learn:
      "Limit each maintenance action and verify capacity before continuing. The simulator rejects the oversized request.",
    source: "Amazon S3 · February 2017",
    history:
      "A maintenance command removed more servers than intended. AWS added safeguards to limit how quickly capacity could be removed.",
    url: "https://aws.amazon.com/message/41926/",
  },
  {
    title: "A tale of two North Poles",
    short: "Split regions",
    brief:
      "“West sees a paid parcel. Central says it never arrived.” Is the gift lost, or is the sleigh crew missing part of the picture?",
    events: [
      "West → Central link goes quiet.",
      "Noel · West receipts still printing.",
      "Central has no new West manifests.",
      "Link restored. Held parcels released.",
    ],
    cause: [
      "Wrapping supplies ran out",
      "The store never recorded the purchase",
      "A partition delayed West manifests",
    ],
    why: [
      "The workshop has spare capacity.",
      "West saved the receipt and parcel together.",
      "Central dispatch could only see its own orders until the regional link recovered.",
    ],
    answer: 2,
    fix: [
      "Charge every customer again",
      "Send new checkouts to Central during the split",
      "Add more wrapping stations",
    ],
    best: 1,
    learn:
      "Keep checkout and dispatch on the same reachable side of the split. This assumes Central can safely accept the writes. Existing orders keep their original IDs.",
    source: "GitHub · October 2018",
    history:
      "A network partition disrupted database replication. GitHub prioritized preserving data and worked through a backlog of webhooks and other jobs during recovery.",
    url: "https://github.blog/news-insights/company-news/oct21-post-incident-analysis/",
  },
];

// Harper wraps Resource results in data. The standalone preview returns the array.
export function readRecordings(payload) {
  const runs = Array.isArray(payload) ? payload : payload?.data;
  if (
    !Array.isArray(runs) ||
    runs.length !== cases.length ||
    !runs.every(
      (pair) =>
        Array.isArray(pair) &&
        pair.length === 2 &&
        pair.every(
          (run) =>
            Array.isArray(run?.frames) &&
            run.frames.length === 91 &&
            Array.isArray(run.orders) &&
            run.orders.length === 750,
        ),
    )
  ) {
    throw new Error("Incomplete Day 25 recording set");
  }
  return runs;
}

export function routePayment(order, mode, signal, health) {
  const unhealthy =
    signal === "purchases" ? health.successRate < 0.95 : !health.heartbeat;
  if (mode === "single") return "primary";
  if (health.isolated || unhealthy) return "backup";
  if (mode === "both" && order.slot >= 5) return "backup";
  return "primary";
}

export function lanesAfterChange(requested, floor, limit) {
  const remaining = 10 - requested;
  if (remaining < floor || requested > limit) return 10;
  return remaining;
}

export function acceptSale(region, policy, connected, stock) {
  if (!connected && policy === "quorum") return "blocked";
  if (policy === "owner" && region !== "West")
    return connected ? "forward" : "blocked";
  if (stock[region] < 1) return "sold out";
  return "confirmed";
}

export function simulate(k, config, orders) {
  const batches = Array.from({ length: 91 }, () => []);
  for (const order of orders) batches[order.start].push(order);
  const frames = [];
  let paid = 0,
    failed = 0,
    diverted = 0,
    peak = 0,
    completed = 0,
    late = 0,
    backlog = [],
    cleared = null;
  let stock = { West: 1, Central: 1 },
    sales = [],
    blocked = 0,
    conflict = 0;
  for (let t = 0; t <= 90; t++) {
    const fault = t >= 15 && t < 60;
    const batch = batches[t];
    let frame = { t, fault };
    if (k === 0) {
      let primary = 0,
        backup = 0,
        errors = 0;
      const lastBatch = frames[t - 1];
      const health = {
        isolated: fault && t >= config.isolateAt && config.mode !== "single",
        heartbeat: !(config.fault === "offline" && fault && t > 15),
        // While diverted, synthetic probes keep checking the primary.
        successRate:
          !fault || t === 15
            ? 1
            : lastBatch.primary + lastBatch.errors > 0
              ? lastBatch.primary / (lastBatch.primary + lastBatch.errors)
              : config.fault === "offline"
                ? 0
                : 0.7,
      };
      const trace = batch.map((order, slot) => {
        const path = routePayment(
          { ...order, slot },
          config.mode,
          config.signal,
          health,
        );
        const lost =
          path === "primary" &&
          (config.fault === "offline" ? fault : order.lost);
        if (path === "backup") backup++;
        else if (lost) errors++;
        else primary++;
        return { id: order.id, path, lost };
      });
      paid += primary + backup;
      failed += errors;
      diverted += backup;
      // Synthetic inter-site work. Sync messages never charge a shopper.
      const accumulating =
        config.mode !== "single" && config.fault !== "offline" && errors > 0;
      const pending = Math.max(
        0,
        (lastBatch?.pending ?? 0) + (accumulating ? 2 : -2),
      );
      Object.assign(frame, {
        pending,
        peakPending: Math.max(pending, lastBatch?.peakPending ?? 0),
        primary,
        backup,
        errors,
        paid,
        failed,
        diverted,
        trace,
        health,
      });
    } else if (k === 1) {
      const incoming = batch.length ? config.rate : 0;
      const lanes = fault
        ? lanesAfterChange(8, config.floor, config.limit)
        : 10;
      for (let j = 0; j < incoming; j++) backlog.push(t);
      const sent = backlog.splice(0, lanes * 2);
      completed += sent.length;
      late += sent.filter((start) => t - start > 5).length;
      peak = Math.max(peak, backlog.length);
      if (t >= 60 && peak && backlog.length === 0 && cleared === null)
        cleared = t;
      Object.assign(frame, {
        incoming,
        lanes,
        completed,
        late: late + backlog.filter((start) => t - start > 5).length,
        queue: backlog.length,
        peak,
        sent: sent.length,
        cleared,
      });
    } else {
      if (t === 60) {
        conflict = Math.max(0, sales.length - 1);
        stock.West = stock.Central = Math.max(0, 1 - sales.length);
      }
      const region = t === 24 ? "West" : t === 40 ? "Central" : null;
      if (region) {
        const result = acceptSale(region, config.policy, !fault, stock);
        if (result === "confirmed") {
          stock[region]--;
          sales.push(region);
        } else if (result === "blocked") blocked++;
        frame.result = result;
      }
      Object.assign(frame, {
        stock: { ...stock },
        sales: [...sales],
        blocked,
        conflict,
        region,
      });
    }
    frames.push(frame);
  }
  return frames;
}
