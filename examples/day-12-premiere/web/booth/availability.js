export function boothAvailability(state) {
  if (!state) return "loading";
  if (!state.seat && state.seats >= state.capacity) return "waiting";
  if (state.slotsRemaining === 0) return "clips-full";
  return "open";
}
export function countdownText(expiresAt, now = Date.now()) {
  const seconds = Math.max(0, Math.ceil((Number(expiresAt) - now) / 1000));
  if (!seconds) return "Expired";
  const hours = Math.floor(seconds / 3600),
    minutes = Math.floor((seconds % 3600) / 60),
    rest = seconds % 60;
  return `${String(hours).padStart(2, "0")}h ${String(minutes).padStart(2, "0")}m ${String(rest).padStart(2, "0")}s left`;
}
