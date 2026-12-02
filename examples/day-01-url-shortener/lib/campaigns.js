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
      // Dashboard reads never acquire write locks or mutate records.
      return seed({}, linkId);
    },
    async record(event) {
      return transaction(async () => {
        const record = await totals.update(event.linkId);
        // Merge an atomic delta across nodes instead of replacing a read value.
        record.addTo('total', 1); await record.save();
        await events.put(event.id, event);
      });
    }
  };
}
