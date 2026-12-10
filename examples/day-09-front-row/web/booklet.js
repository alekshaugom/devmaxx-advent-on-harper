// Bounded personal history. Current ownership always comes from the server.
export function remember(previous, seats) {
  const history = { ...previous };
  for (const seat of seats) {
    if (seat.mine && seat.status === 'sold') {
      history[seat.id] = { id: seat.id, until: seat.until, ticket: seat.ticket };
    }
  }
  return Object.fromEntries(Object.entries(history).filter(([id, value]) =>
    /^[A-J](?:[1-9]|1[0-2])$/.test(id) && value?.id === id && Number.isFinite(value.until)));
}
export function pastTickets(history, seats, now) {
  return Object.values(history).flatMap(ticket => {
    const current = seats.find(s => s.id === ticket.id);
    if (!current || (current.mine && current.status === 'sold' && current.until > now)) return [];
    const status = current.until <= now ? 'available' : current.status;
    return [{ ...ticket, current, label: status === 'available' ? 'Back in the room' :
      current.mine ? 'In your checkout' : status === 'held' ? 'Someone’s making a move' : 'Claimed by someone else',
      available: status === 'available' }];
  });
}
