import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { LuArrowRight } from "react-icons/lu";
import { Card, Skeleton } from "./ui";
import { CURRENT_SEASON, useSeason } from "../context/SeasonContext";
import { useEraFormat } from "../hooks/useEraFormat";
import { useI18n } from "../i18n/LanguageContext";
import { getEraForSeason, otherEra } from "../lib/eras";
import { getTeamColor } from "../lib/teams";

// three.js loads only once the card scrolls near the viewport.
const CarViewer = lazy(() => import("./CarViewer"));

const KEY_SPECS = ["engine", "hybrid", "minWeight"];

// True once the element has come within `margin` of the viewport; stays true.
function useSeen(margin = "200px") {
  const ref = useRef(null);
  const [seen, setSeen] = useState(() => typeof IntersectionObserver === "undefined");
  useEffect(() => {
    const el = ref.current;
    if (seen || !el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setSeen(true);
      },
      { rootMargin: margin }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [seen, margin]);
  return [ref, seen];
}

function ViewerSkeleton() {
  return (
    <div className="aspect-[16/10] w-full p-3">
      <Skeleton className="size-full" />
    </div>
  );
}

/**
 * The selected season's era car in the team's colour, with a few key specs and a link to the Garage.
 * Renders nothing for seasons without a model (before 2009, 2014–16).
 */
export function GarageCard({ constructorId, teamName }) {
  const { t } = useI18n();
  const f = useEraFormat();
  const { season: selected, withSeason } = useSeason();
  const season = selected === CURRENT_SEASON ? new Date().getFullYear() : Number(selected);
  const era = getEraForSeason(season);
  const [ref, seen] = useSeen();
  if (!era) return null;

  const span = f.span(era);
  const credit = era.credit;

  return (
    <Card
      title={t("garage.card.title", { season })}
      action={
        <Link
          to={withSeason("/garage", { a: era.id, b: otherEra(era.id).id, team: constructorId })}
          className="inline-flex h-10 items-center gap-2 rounded-panel border border-line-strong px-3 text-sm font-medium text-ink hover:bg-surface-3 transition-colors duration-150"
        >
          {t("garage.card.compare")}
          <LuArrowRight className="size-4" aria-hidden />
        </Link>
      }
      className="mb-8"
      bodyClassName="grid lg:grid-cols-5"
    >
      <div ref={ref} className="min-w-0 lg:col-span-3 lg:border-r lg:border-line">
        {seen ? (
          <Suspense fallback={<ViewerSkeleton />}>
            <CarViewer
              src={era.model}
              color={getTeamColor(constructorId)}
              label={t("garage.viewer.label", { era: f.label(era), team: teamName })}
            />
          </Suspense>
        ) : (
          <ViewerSkeleton />
        )}
      </div>
      <div className="flex flex-col gap-4 border-t border-line p-4 sm:p-5 lg:col-span-2 lg:border-t-0">
        <p className="text-sm text-ink-2">{t("garage.card.hint", { era: f.name(era), span, team: teamName })}</p>
        <dl className="divide-y divide-line">
          {KEY_SPECS.map((key) => {
            const parts = f.spec(era, key, season);
            return (
              <div key={key} className="flex min-h-12 items-baseline justify-between gap-4 py-2">
                <dt className="label-caps">{t(`garage.spec.${key}`)}</dt>
                <dd className="text-right">
                  <span className={`font-display text-2xl ${parts.known ? "text-ink" : "text-ink-3"}`}>
                    {parts.known ? parts.main : "—"}
                  </span>
                  {parts.unit && <span className="ml-1 text-xs text-ink-3">{parts.unit}</span>}
                </dd>
              </div>
            );
          })}
        </dl>
        <p className="mt-auto text-xs text-ink-3">
          <a
            href={credit.url}
            target="_blank"
            rel="noreferrer"
            className="underline decoration-line-strong underline-offset-2 hover:text-ink hover:decoration-ink"
          >
            {t("garage.card.credit", { title: credit.title, author: credit.author.name, licence: credit.licence.name })}
            <span className="sr-only"> {t("common.wiki.newTab")}</span>
          </a>
        </p>
      </div>
    </Card>
  );
}
