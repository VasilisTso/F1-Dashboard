import { useMemo } from "react";
import { useI18n } from "../i18n/LanguageContext";
import { NO_LIMIT, specForSeason, specRange } from "../lib/eras";

// Display helpers for regulation eras and their specs (Garage page, constructor card).
export function useEraFormat() {
  const { t, fmt } = useI18n();

  return useMemo(() => {
    // Dictionary entry or the given fallback (t returns the key itself when an entry is missing).
    const tOr = (key, fallback) => {
      const s = t(key);
      return s === key ? fallback : s;
    };

    // "2009–2013", or "2026+" for the open-ended current era. Years stay unformatted ("2026", not "2.026").
    const span = (era) => (era.to ? `${era.from}–${era.to}` : `${era.from}+`);
    const name = (era) => t(`garage.eras.${era.id}`);
    const label = (era) => `${span(era)} · ${name(era)}`;
    const unit = (u) => (u ? tOr(`garage.unit.${u}`, u) : "");

    /**
     * One spec as display parts, number first: { main, unit, list, known, source }.
     * With `season` the per-year figure is used; without it a spec that changed during the era shows its range.
     */
    const spec = (era, key, season) => {
      const s = season ? specForSeason(era, key, season) : era?.specs[key];
      const out = { main: "", unit: "", list: null, known: true, source: s?.source };
      const v = s?.value;
      if (v == null) return { ...out, known: false, main: t("garage.value.unknown") };
      if (v === NO_LIMIT) return { ...out, main: t("garage.value.none") };
      if (typeof v === "boolean") return { ...out, main: t(v ? "garage.value.yes" : "garage.value.no") };
      if (Array.isArray(v)) return { ...out, list: v.map((k) => t(`garage.notable.${k}`)) };
      if (typeof v === "number") {
        const range = season ? null : specRange(s);
        const main =
          range && range.min !== range.max ? `${fmt.number(range.min)}–${fmt.number(range.max)}` : fmt.number(v);
        return { ...out, main, unit: unit(s.unit) };
      }
      return { ...out, main: tOr(`garage.value.${v}`, v) };
    };

    // Comparable text of a spec, for spotting differences between eras.
    const specText = (parts) => (parts.list ? parts.list.join(", ") : `${parts.main} ${parts.unit}`.trim());

    return { span, name, label, spec, specText };
  }, [t, fmt]);
}
