export function isHarperDestination(destination) {
  const url = new URL(destination);
  return url.hostname === 'harper.fast' || url.hostname.endsWith('.harper.fast') ||
    (url.hostname === 'github.com' && /^\/(HarperFast\/|alekshaugom\/devmaxx-advent-on-harper(?:\/|$))/i.test(url.pathname));
}
// Random short codes give a stable mixed order without changing historical dates.
export function campaignOrder(a, b) {
  return Number(isHarperDestination(a.destination)) - Number(isHarperDestination(b.destination)) ||
    a.id.localeCompare(b.id, 'en');
}

export function clickAccounting({ totals, events, transaction }) {
  async function seed(record, linkId) {
    if (Number.isSafeInteger(record.total)) return record.total;
    let total = 0;
    for await (const event of events.search({ conditions: [{ attribute: 'linkId', comparator: 'equals', value: linkId }] })) total++;
    return total;
  }
  return {
    async total(linkId) {
      const current = await totals.get(linkId);
      if (Number.isSafeInteger(current?.total)) return current.total;
      return transaction(async () => {
        const record = await totals.lock(linkId, { timeout: 3000 });
        const total = await seed(record, linkId);
        record.update({ total }); await record.save(); return total;
      });
    },
    async record(event) {
      return transaction(async () => {
        const record = await totals.lock(event.linkId, { timeout: 3000 });
        const total = await seed(record, event.linkId);
        await events.put(event.id, event);
        record.update({ total: total + 1 }); await record.save();
      });
    }
  };
}
