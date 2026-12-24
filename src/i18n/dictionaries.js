// One file per namespace and language; keys are "namespace.key" (nested objects allowed).
// Plurals: { one: "{count} win", other: "{count} wins" }. Interpolation: "{name}".
import enCommon from "./en/common";
import enOverview from "./en/overview";
import enDrivers from "./en/drivers";
import enConstructors from "./en/constructors";
import enRaces from "./en/races";
import enPlay from "./en/play";
import enGarage from "./en/garage";
import enPrivacy from "./en/privacy";
import enCredits from "./en/credits";
import elCommon from "./el/common";
import elOverview from "./el/overview";
import elDrivers from "./el/drivers";
import elConstructors from "./el/constructors";
import elRaces from "./el/races";
import elPlay from "./el/play";
import elGarage from "./el/garage";
import elPrivacy from "./el/privacy";
import elCredits from "./el/credits";

export const DICTIONARIES = {
  en: { common: enCommon, overview: enOverview, drivers: enDrivers, constructors: enConstructors, races: enRaces, play: enPlay, garage: enGarage, privacy: enPrivacy, credits: enCredits },
  el: { common: elCommon, overview: elOverview, drivers: elDrivers, constructors: elConstructors, races: elRaces, play: elPlay, garage: elGarage, privacy: elPrivacy, credits: elCredits },
};
