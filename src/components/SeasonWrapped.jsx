import { Fragment, useMemo } from "react";
import { Link } from "react-router-dom";
import { LuArrowRight } from "react-icons/lu";
import {
  useConstructorStandings,
  useDriverStandings,
  useSchedule,
  useSeasonResults,
  useSeasonSprints,
} from "../hooks/queries";
import { useSeason } from "../context/SeasonContext";
import { seasonWrapped } from "../lib/wrapped";
import { useI18n } from "../i18n/LanguageContext";
import { Card, ErrorState, Skeleton, StatGrid, StatTile, TeamStripe } from "./ui";

const inlineLink =
  "font-medium text-ink underline decoration-line-strong underline-offset-2 hover:decoration-ink transition-colors duration-150";

const footerLink =
  "inline-flex h-10 items-center gap-1 rounded-panel px-2 -ml-2 text-sm font-medium text-ink-2 hover:bg-surface-3 hover:text-ink transition-colors duration-150";

// Names of everyone sharing a stat, each linking to their driver page. Ties show family names
// so the hint stays on one or two lines.
function Holders({ holders, withSeason }) {
  return holders.map((d, i) => (
    <Fragment key={d.id}>
      {i > 0 && ", "}
      <Link to={withSeason(`/drivers/${d.id}`)} className={inlineLink}>
        {holders.length > 1 ? d.familyName : d.name}
      </Link>
    </Fragment>
  ));
}

function ChampionBlock({ kind, champ, season, withSeason }) {
  const { t, fmt } = useI18n();
  const to = withSeason(kind === "drivers" ? `/drivers/${champ.id}` : `/constructors/${champ.id}`);
  const isDriver = kind === "drivers";
  return (
    <div className="flex items-start gap-3">
      <TeamStripe constructorId={champ.constructorId} className={isDriver ? "h-16" : "h-10"} />
      <div className="min-w-0 flex-1">
        <p className="label-caps">{t(`overview.wrapped.${kind}Champion`, { season })}</p>
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <Link
            to={to}
            className={`min-w-0 font-display uppercase text-ink text-balance underline decoration-transparent underline-offset-2 hover:decoration-ink transition-colors duration-150 ${
              isDriver ? "text-3xl" : "text-xl"
            }`}
          >
            {champ.name}
          </Link>
          <span className="shrink-0 font-semibold text-ink">
            {fmt.points(champ.points)} <span className="text-xs font-normal text-ink-3">{t("common.pts")}</span>
          </span>
        </div>
        <p className="mt-0.5 text-sm text-ink-2">
          {champ.team && <>{champ.team} · </>}
          {champ.margin != null &&
            t("overview.wrapped.margin", { points: fmt.points(champ.margin), name: champ.runnerUp })}
        </p>
        {isDriver && champ.clinch && (
          <p className="mt-1 text-sm text-ink">
            {t(champ.clinch.final ? "overview.wrapped.clinchedFinal" : "overview.wrapped.clinched", {
              round: champ.clinch.round,
            })}
            {champ.clinch.raceName && (
              <>
                {", "}
                <Link to={withSeason(`/races/${season}/${champ.clinch.round}`)} className={inlineLink}>
                  {champ.clinch.raceName}
                </Link>
              </>
            )}
          </p>
        )}
      </div>
    </div>
  );
}

function LeaderTile({ label, stat, withSeason }) {
  return (
    <StatTile
      label={label}
      value={stat?.value ?? null}
      hint={stat && <Holders holders={stat.holders} withSeason={withSeason} />}
    />
  );
}

function WrappedSkeleton({ title, label }) {
  return (
    <Card title={title}>
      <span className="sr-only" role="status">
        {label}
      </span>
      <Skeleton className="h-8 w-48" />
      <Skeleton className="mt-2 h-4 w-64" />
      <Skeleton className="mt-6 h-10 w-56" />
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-2">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="h-28" />
        ))}
      </div>
    </Card>
  );
}

// Off-season summary of the running season. Replaces the "Next race" card once the final round
// is classified; every query it reads is already used (and cached) elsewhere in the app.
export function SeasonWrapped() {
  const { t, fmt } = useI18n();
  const { withSeason } = useSeason();
  const queries = [useSeasonResults(), useSeasonSprints(), useDriverStandings(), useConstructorStandings(), useSchedule()];
  const [resultsQ, sprintsQ, driversQ, constructorsQ, scheduleQ] = queries;

  const wrapped = useMemo(
    () =>
      resultsQ.data && sprintsQ.data && driversQ.data && constructorsQ.data && scheduleQ.data
        ? seasonWrapped(
            resultsQ.data,
            sprintsQ.data,
            { drivers: driversQ.data.standings, constructors: constructorsQ.data.standings },
            scheduleQ.data
          )
        : null,
    [resultsQ.data, sprintsQ.data, driversQ.data, constructorsQ.data, scheduleQ.data]
  );

  const title = t("overview.wrapped.title");
  if (queries.some((q) => q.error)) {
    return (
      <ErrorState
        title={t("overview.wrapped.error")}
        onRetry={() => queries.filter((q) => q.error).forEach((q) => q.refetch())}
      />
    );
  }
  if (!wrapped) return <WrappedSkeleton title={title} label={t("overview.wrapped.loading")} />;
  if (!wrapped.driverChampion) {
    return (
      <Card title={title}>
        <p className="text-sm text-ink-2">{t("overview.seasonOver")}</p>
      </Card>
    );
  }

  const season = driversQ.data.season;
  const climb = wrapped.biggestClimb;
  return (
    <Card title={title} className="flex flex-col" bodyClassName="flex flex-1 flex-col p-4 sm:p-5">
      <ChampionBlock kind="drivers" champ={wrapped.driverChampion} season={season} withSeason={withSeason} />
      {wrapped.constructorChampion && (
        <div className="mt-5 border-t border-line pt-4">
          <ChampionBlock
            kind="constructors"
            champ={wrapped.constructorChampion}
            season={season}
            withSeason={withSeason}
          />
        </div>
      )}

      <h3 className="label-caps mt-6 mb-3">{t("overview.wrapped.stats")}</h3>
      <StatGrid className="grid-cols-2 sm:grid-cols-4 lg:grid-cols-2">
        <LeaderTile label={t("overview.wrapped.mostWins")} stat={wrapped.mostWins} withSeason={withSeason} />
        <LeaderTile label={t("overview.wrapped.mostPodiums")} stat={wrapped.mostPodiums} withSeason={withSeason} />
        <LeaderTile label={t("overview.wrapped.mostPoles")} stat={wrapped.mostPoles} withSeason={withSeason} />
        <LeaderTile
          label={t("overview.wrapped.mostFastestLaps")}
          stat={wrapped.mostFastestLaps}
          withSeason={withSeason}
        />
        <StatTile
          label={t("overview.wrapped.biggestClimb")}
          value={climb?.gain ?? null}
          hint={
            climb && (
              <>
                <Holders holders={[climb.driver]} withSeason={withSeason} />
                {" · "}
                {t("overview.wrapped.climbFrom", { grid: climb.grid, position: climb.position })}
                {climb.raceName && (
                  <>
                    {" · "}
                    <Link to={withSeason(`/races/${season}/${climb.round}`)} className={inlineLink}>
                      {climb.raceName}
                    </Link>
                  </>
                )}
              </>
            )
          }
        />
        <StatTile
          label={t("overview.wrapped.winners")}
          value={wrapped.distinctWinners}
          hint={t("overview.wrapped.winnersHint", { count: wrapped.races, n: fmt.number(wrapped.races) })}
        />
        <LeaderTile
          label={t("overview.wrapped.mostPointsFinishes")}
          stat={wrapped.mostPointsFinishes}
          withSeason={withSeason}
        />
        <LeaderTile label={t("overview.wrapped.mostDnfs")} stat={wrapped.mostDnfs} withSeason={withSeason} />
      </StatGrid>

      <div className="mt-auto flex flex-wrap gap-x-6 pt-4">
        <Link to={withSeason("/drivers")} className={footerLink}>
          {t("overview.wrapped.driversLink")} <LuArrowRight className="size-4" aria-hidden />
        </Link>
        <Link to={withSeason("/constructors")} className={footerLink}>
          {t("overview.wrapped.constructorsLink")} <LuArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
    </Card>
  );
}
