import data from "../data/eras.json";

// Regulation eras shown in the Garage (one generic car model per era). Specs: src/data/eras.json.
// A spec value of "none" means the regulations set no limit; null means the figure is not known.
export const ERAS = data.eras;
export const NO_LIMIT = "none";

export const getEra = (id) => ERAS.find((era) => era.id === String(id)) ?? null;

// Era a season belongs to, or null for seasons without a model (before 2009, and 2014–16).
export function getEraForSeason(season) {
  const year = Number(season);
  if (!Number.isFinite(year)) return null;
  return ERAS.find((era) => year >= era.from && (era.to == null || year <= era.to)) ?? null;
}

// A spec's value for one season: the per-year figure when the era has one (e.g. minimum weight), else the era value.
export function specForSeason(era, key, season) {
  const spec = era?.specs[key];
  if (!spec) return null;
  const year = spec.byYear?.[String(season)];
  return year ? { ...spec, value: year.value, source: year.source } : spec;
}
