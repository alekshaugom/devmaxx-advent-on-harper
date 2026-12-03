// A local preview is navigable without changing the publication state.
export function calendarDays(days, includeDrafts = false) {
  return days.map(({example, ...day}) => {
    const preview = includeDrafts && day.status === 'planned' && Boolean(example);
    return {...day, ...(preview ? {preview:true} : {}), href:day.status === 'published' || preview ? `/day/${day.day}/` : null};
  });
}
