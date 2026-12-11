export const fold = (value) =>
  value
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase("en")
    .replace(/\s+/g, " ")
    .trim();
export function validate(input) {
  const fail = (message) => {
    throw Object.assign(new Error(message), { statusCode: 400 });
  };
  if (!input || typeof input !== "object" || Array.isArray(input))
    fail("Send a search object.");
  const {
    q = "",
    country = "",
    region = "",
    kind = "river",
    mode = "prefix",
    offset = 0,
  } = input;
  if (typeof q !== "string" || q.length > 80 || /[\x00-\x1f]/.test(q))
    fail("Use a search of at most 80 characters.");
  if (typeof country !== "string" || !/^(?:US|CA|MX)?$/.test(country))
    fail("Choose a country from the suggestions.");
  if (
    typeof region !== "string" ||
    !/^(?:(?:US|CA|MX)\.[\w-]{1,20})?$/.test(region)
  )
    fail("Choose a region from the suggestions.");
  if (region && country && !region.startsWith(country + "."))
    fail("The region must belong to the selected country.");
  if (!["river", "country", "region"].includes(kind))
    fail("Choose river, country, or region.");
  if (!["prefix", "fuzzy"].includes(mode))
    fail("Choose a supported search mode.");
  if (!Number.isInteger(offset) || offset < 0 || offset > 180 || offset % 20)
    fail("Browse up to ten pages; narrow your search to see more.");
  const query = fold(q);
  if (query && [...query].length < 3) fail("Type at least three characters.");
  if (query.split(" ").length > 8) fail("Use at most eight words.");
  if (mode === "fuzzy" && query && [...query].length < 4)
    fail("Type four characters for typo-tolerant search.");
  if (input.group !== undefined && typeof input.group !== "boolean")
    fail("Use a boolean grouping option.");
  return {
    q: query,
    country,
    region,
    kind,
    mode,
    offset,
    ...(input.group === true ? { group: true } : {}),
  };
}
export function queryFor(input, limit = 20) {
  const { q, country, region, kind, mode, offset } = input;
  const conditions = [];
  if (q)
    conditions.push({
      attribute: kind === "river" ? "riverSearch" : "placeSearch",
      comparator: mode === "fuzzy" ? "matches_fuzzy_prefix" : "matches_prefix",
      value: q,
      maxIndexLagMilliseconds: 0,
      waitForIndexMilliseconds: 2000,
    });
  if (country)
    conditions.push({
      attribute: kind === "river" ? "in" + country : "countryCode",
      comparator: "equals",
      value: kind === "river" ? true : country,
    });
  if (region && kind === "river")
    conditions.push({
      attribute: "regionCode",
      comparator: "equals",
      value: region,
    });
  if (kind !== "river")
    conditions.push({ attribute: "kind", comparator: "equals", value: kind });
  const select =
    kind === "river"
      ? [
          "id",
          "name",
          "aliases",
          "countryCode",
          "countryCodes",
          "country",
          "regionCode",
          "region",
          "lat",
          "lon",
        ]
      : ["id", "name", "kind", "countryCode", "country", "regionCode", "count"];
  if (q) select.push("$score");
  return { conditions, select, limit, offset, ...(!q ? { sort: "id" } : {}) };
}
