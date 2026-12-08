// Ages of majority, for calls whose rules ask for "the age of majority where they reside"
// without giving a number. Checked on 8 December 2026 against Wikipedia's "Age of majority"
// list (https://en.wikipedia.org/wiki/Age_of_majority). Only countries with one clear civil-law
// age are listed; for any other country the desk asks the applicant to check.
//
// A country is either an age, or { age, regions } when part of it differs (ISO 3166-2 codes).

export const MAJORITY_SOURCE = "Wikipedia's age of majority list, read 8 December 2026";

const EIGHTEEN = [
  "AL", "AM", "AR", "AT", "AU", "AZ", "BA", "BD", "BE", "BG", "BO", "BR", "BY", "CH", "CL", "CN",
  "CO", "CR", "CY", "CZ", "DE", "DK", "DO", "EC", "EE", "ES", "FI", "FR", "GE", "GH", "GR", "GT",
  "HR", "HU", "IE", "IL", "IN", "IS", "IT", "JP", "KE", "KZ", "LK", "LT", "LU", "LV", "MA", "MD",
  "ME", "MK", "MT", "MX", "MY", "NL", "NO", "NP", "PA", "PE", "PH", "PK", "PL", "PT", "PY", "RO",
  "RS", "RU", "SE", "SI", "SK", "SV", "TN", "TR", "TW", "UA", "UY", "VE", "ZA",
];

const AGES = {
  ...Object.fromEntries(EIGHTEEN.map((c) => [c, 18])),
  DZ: 19,
  KR: 19,
  NZ: 20,
  TH: 20,
  US: { age: 18, regions: { "US-AL": 19, "US-NE": 19, "US-MS": 21, "US-PR": 21 } },
  CA: { age: 18, regions: { "CA-BC": 19, "CA-NB": 19, "CA-NL": 19, "CA-NS": 19, "CA-NT": 19, "CA-NU": 19, "CA-YT": 19 } },
  GB: { age: 18, regions: { "GB-SCT": 16 } },
};

const REGION_NAMES = {
  "US-AL": "Alabama", "US-NE": "Nebraska", "US-MS": "Mississippi", "US-PR": "Puerto Rico",
  "CA-BC": "British Columbia", "CA-NB": "New Brunswick", "CA-NL": "Newfoundland and Labrador",
  "CA-NS": "Nova Scotia", "CA-NT": "the Northwest Territories", "CA-NU": "Nunavut", "CA-YT": "Yukon",
  "GB-SCT": "Scotland",
};

/**
 * The age of majority for a place.
 * :returns: { low, high, age?, exceptions? } where age is set when one number applies,
 *   or null when the country is not listed.
 */
export function majorityAge(country, subregion) {
  const entry = AGES[country];
  if (entry == null) return null;
  if (typeof entry === "number") return { low: entry, high: entry, age: entry };
  if (subregion && subregion in entry.regions) {
    const age = entry.regions[subregion];
    return { low: age, high: age, age, region: REGION_NAMES[subregion] || subregion };
  }
  // A known region that is not an exception takes the country's age; an unknown one
  // ("XX-other" or none) leaves the range open.
  if (subregion && !subregion.endsWith("-other")) return { low: entry.age, high: entry.age, age: entry.age };
  const all = [entry.age, ...Object.values(entry.regions)];
  const byAge = new Map();
  for (const [code, age] of Object.entries(entry.regions)) byAge.set(age, [...(byAge.get(age) || []), REGION_NAMES[code] || code]);
  const and = (list) => (list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list.at(-1)}` : list[0]);
  const exceptions = and([...byAge].map(([age, places]) => `${age} in ${and(places)}`));
  return { low: Math.min(...all), high: Math.max(...all), countryAge: entry.age, exceptions };
}
