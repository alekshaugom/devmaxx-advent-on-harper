// One batch per second. A stable route for each order makes both runs comparable.
export function run(kind, fixed) {
  let queue = [],
    shipped = 0,
    failed = 0,
    orders = [];
  const frames = [];
  for (let t = 0; t <= 90; t++) {
    const outage = t >= 15 && t < 60;
    const split = kind === 2 && outage;
    const removed = kind === 1 && outage && !fixed;
    const down = kind === 0 && outage && !fixed;
    const capacity = removed ? 4 : 20;
    let errors = 0;
    if (t < 75)
      for (let i = 0; i < 10; i++) {
        const west = i % 2 === 0;
        const lost = down && i % 4 === 0;
        const held = split && west && !fixed;
        const order = {
          id: 2500 + orders.length,
          start: t,
          route: west ? "West" : "Central",
          lost,
          held,
          rerouted: fixed && west && outage && kind !== 1,
          ready: lost ? null : held ? 60 : t,
        };
        orders.push(order);
        if (lost) {
          errors++;
          failed++;
        } else queue.push(order);
      }
    let slots = capacity;
    queue = queue.filter((o) => {
      if (o.ready > t || !slots) return true;
      slots--;
      o.sent = t;
      shipped++;
      return false;
    });
    frames.push({
      t,
      errors,
      failed,
      queue: queue.length,
      shipped,
      capacity,
      held: queue.filter((o) => o.ready > t).length,
      late: orders.filter(
        (o) =>
          o.start + 5 <= t &&
          (o.sent == null || o.sent > o.start + 5) &&
          !o.lost,
      ).length,
      alert: down
        ? [1, 2]
        : removed
          ? [4, 5]
          : split
            ? [2, 3]
            : queue.length
              ? [5]
              : [],
    });
  }
  return { frames, orders };
}
export function recordings() {
  return [0, 1, 2].map((k) => [run(k, false), run(k, true)]);
}
