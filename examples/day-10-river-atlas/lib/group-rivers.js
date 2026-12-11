// Dataset-wide audited identities group channels and sections, never names alone.
export function groupRivers(rows, identities = new Map()) {
  const byId = new Map(rows.map((row) => [row.id, row]));
  const groups = new Map();
  for (const row of rows) {
    const g = row.geometry;
    const coords = g && [
      g.upstreamLat,
      g.upstreamLon,
      g.downstreamLat,
      g.downstreamLon,
    ];
    const identity = identities.get(row.id);
    const key = identity
      ? `identity:${identity.id}`
      : g?.status === "derived" && g.geometryId && coords.every(Number.isFinite)
        ? JSON.stringify([g.sourceUrl, g.geometryId, ...coords])
        : `record:${row.id}`;
    if (!groups.has(key))
      groups.set(key, {
        ...(byId.get(identity?.id) || row),
        ...(identity?.kind
          ? {
              identityNote: identity.note,
              overview: identity.overview,
              overviewSource: identity.overviewSource,
              overviewBasis: identity.overviewBasis,
              ...(identity.geometryOverride
                ? { geometry: identity.geometryOverride }
                : {}),
            }
          : {}),
        records: [],
        aliases: [...(row.aliases || [])],
      });
    const group = groups.get(key);
    group.records.push({
      id: row.id,
      name: row.name,
      country: row.country,
      role: identity?.memberRoles?.[row.id] || "Source record",
    });
    group.aliases = [
      ...new Set([...group.aliases, ...(row.aliases || []), row.name]),
    ].filter((n) => n !== group.name);
    group.countryCodes = [
      ...new Set([
        ...(group.countryCodes || [group.countryCode]),
        ...(row.countryCodes || [row.countryCode]),
      ]),
    ];
    if (row.identityUnresolved) {
      group.identityUnresolved = true;
      group.identityUnresolvedReasons = [
        ...new Set([
          ...(group.identityUnresolvedReasons || []),
          ...(row.identityUnresolvedReasons || []),
        ]),
      ];
    }
    if (row.id === "3532104") group.displayName = "Rio Grande / Río Bravo";
  }
  return [...groups.values()].map((group) => ({
    ...group,
    records: group.records.sort(
      (a, b) =>
        Number(b.id === group.id) - Number(a.id === group.id) ||
        Number(a.id) - Number(b.id),
    ),
  }));
}
