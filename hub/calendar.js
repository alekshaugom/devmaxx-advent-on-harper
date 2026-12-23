// Denver observes MST (UTC-7) throughout December 2026.
export const releaseTime = (day) => Date.UTC(2026, 11, day, 7);

// A connected release is accessible as soon as the new component serves traffic.
// The manifest still has to include the day. Drafts stay private.
const opensAt = (entry) =>
  entry.releaseOnDeploy === true ? 0 : releaseTime(entry.day);

export function includedDay(day, preview = false) {
  return (
    day.status === "published" ||
    day.status === "scheduled" ||
    (preview && !!day.example) ||
    (day.day === 20 && day.unlisted === true && day.example === "day-20-pulse")
  );
}

export function calendarDays(days, includeDrafts = false, now = Date.now()) {
  return days.map(({ example, unlisted, releaseOnDeploy, directAccess, ...day }) => {
    const ready = ["scheduled", "published"].includes(day.status);
    const live = ready && now >= opensAt({ day: day.day, releaseOnDeploy });
    const preview = includeDrafts && !live && !unlisted && Boolean(example);
    return {
      ...day,
      status: live ? "published" : "planned",
      ...(preview ? { preview: true } : {}),
      ...(ready && !live ? { opensAt: releaseTime(day.day) } : {}),
      href: live || preview ? `/day/${day.day}/` : null,
    };
  });
}

export function releaseSchedule(days, preview = false, clock = Date.now) {
  const routes = new Map(
    days
      .filter((day) => includedDay(day, preview))
      // Scheduled builds can accept direct links before their calendar tile opens.
      .map((day) => [
        day.day,
        day.status === "scheduled" && day.directAccess === true ? 0 : opensAt(day),
      ]),
  );
  return {
    snapshot() {
      const now = clock();
      const calendar = calendarDays(days, preview, now);
      const next = calendar.find((day) => day.opensAt);
      return { calendar, refreshAfter: next ? next.opensAt - now : null };
    },
    allows(path) {
      // Accept only canonical day paths before Harper resolves any file or resource.
      if (/%|\\|\/\/|(?:^|\/)\.{1,2}(?:\/|$)/.test(path)) return false;
      if (!/^\/day(?:\/|$)/i.test(path)) return true;
      const match = /^\/day\/([1-9]\d?)(?:\/|$)/.exec(path);
      if (!match) return false;
      const at = routes.get(Number(match[1]));
      return at !== undefined && (preview || clock() >= at);
    },
  };
}
