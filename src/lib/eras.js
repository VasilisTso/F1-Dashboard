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

// Garage spec list: groups and their spec keys, in display order. Labels: garage.spec.<key>.
export const SPEC_GROUPS = [
  {
    id: "powerUnit",
    keys: ["engine", "displacement", "cylinders", "turbo", "revLimit", "hybrid", "mguK", "mguH", "deployPerLap", "harvestPerLap", "fuelFlow", "raceFuel", "fuel"],
  },
  { id: "chassis", keys: ["minWeight", "maxWidth", "maxWheelbase", "rim"] },
  { id: "aero", keys: ["drs", "groundEffect", "activeAero", "halo"] },
  { id: "notable", keys: ["notable"] },
];

// Lowest and highest per-year value of a spec that changed within the era (e.g. minimum weight), else null.
export function specRange(spec) {
  const values = Object.values(spec?.byYear ?? {})
    .map((y) => y.value)
    .filter((v) => typeof v === "number");
  if (values.length === 0) return null;
  return { min: Math.min(...values), max: Math.max(...values) };
}

// The current season's era (the newest era is open-ended).
export const LATEST_ERA = ERAS.at(-1);

// Newest era that isn't `id`: the default partner in a comparison.
export const otherEra = (id) => [...ERAS].reverse().find((era) => era.id !== String(id)) ?? LATEST_ERA;
