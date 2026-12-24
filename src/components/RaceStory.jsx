import { Suspense, lazy, useMemo, useRef, useState } from "react";
import { LuChartLine } from "react-icons/lu";
import { useRaceStory } from "../hooks/queries";
import { useI18n } from "../i18n/LanguageContext";
import { buildStory, FIRST_LAP_SEASON, FIRST_PIT_SEASON } from "../lib/raceStory";
import { ErrorBoundary } from "./ErrorBoundary";
import { Card, ErrorState, Skeleton } from "./ui";

// Recharts comes with the charts, so it only loads once there is a story to draw.
const RaceCharts = lazy(() => import("./RaceCharts"));

function Progress({ progress }) {
  const { t } = useI18n();
  const text = progress && t("races.story.progress", progress);
  return (
    <div>
      <p className="mb-2 text-sm text-ink-2">{t("races.story.loading")}…</p>
      <div
        role="progressbar"
        aria-label={t("races.story.loading")}
        aria-valuemin={0}
        aria-valuemax={progress?.total}
        aria-valuenow={progress?.loaded}
        aria-valuetext={text ?? undefined}
        className="h-1.5 overflow-hidden rounded-full bg-surface-3"
      >
        <div
          className="h-full origin-left bg-ink-2 motion-safe:transition-transform motion-safe:duration-300"
          style={{ transform: `scaleX(${progress ? Math.min(1, progress.loaded / progress.total) : 0})` }}
        />
      </div>
      <p className="mt-2 min-h-4 text-xs text-ink-3">{text}</p>
    </div>
  );
}

function Fact({ label, children }) {
  return (
    <div className="grid gap-1 py-3 first:pt-0 last:pb-0 sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-4">
      <dt className="label-caps sm:pt-1">{label}</dt>
      <dd className="text-sm text-ink">{children}</dd>
    </div>
  );
}

// The race in words: only facts that can be counted from the data.
function Summary({ story, season, provisional }) {
  const { t, fmt } = useI18n();
  const { lapsLed, climbs, stops } = story.summary;
  const noStops =
    season < FIRST_PIT_SEASON
      ? t("races.story.noPitsBefore", { season: FIRST_PIT_SEASON })
      : t(provisional ? "races.story.pitsNotPublished" : "races.story.noPits");
  return (
    <dl className="divide-y divide-line">
      {lapsLed.length > 0 && (
        <Fact label={t("races.story.lapsLed")}>
          <ul>
            {lapsLed.map((d) => (
              <li key={d.id}>
                {t("races.story.led", { name: d.name, count: d.laps, n: fmt.number(d.laps), total: story.lapCount })}
              </li>
            ))}
          </ul>
        </Fact>
      )}
      <Fact label={t("races.story.climb")}>
        {climbs.length > 0 ? (
          <ul>
            {climbs.map((c) => (
              <li key={c.id}>
                {t("races.story.climbed", c)}{" "}
                <span className="text-ink-2">({t("common.places.gained", { count: c.places, n: c.places })})</span>
              </li>
            ))}
          </ul>
        ) : (
          t("races.story.noClimb")
        )}
      </Fact>
      <Fact label={t("races.story.stops")}>
        {stops ? (
          <>
            {t("races.story.stopsTotal", { count: stops.total, n: fmt.number(stops.total) })}
            {stops.winner &&
              ` ${t("races.story.stopsWinner", { count: stops.winner.count, n: stops.winner.count, name: stops.winner.name })}`}
            {stops.long > 0 && (
              <span className="mt-1 block text-xs text-ink-3">
                {t("races.story.longStops", { count: stops.long, n: stops.long })}
              </span>
            )}
          </>
        ) : (
          noStops
        )}
      </Fact>
    </dl>
  );
}

// How the race was won, lap by lap. Costs about a dozen requests, so it waits for a button;
// a story already cached opens by itself.
function RaceStory({ race }) {
  const { t } = useI18n();
  const season = Number(race.season);
  const [requested, setRequested] = useState(false);
  const bodyRef = useRef(null);
  const { data, error, isFetching, refetch, progress } = useRaceStory(race, { enabled: requested });
  const story = useMemo(() => (data?.lapCount ? buildStory(data, race.results) : null), [data, race.results]);

  // The pressed button disappears; keep keyboard focus in the section instead of losing it.
  const start = (action) => () => {
    bodyRef.current?.focus();
    action();
  };

  let body;
  if (season < FIRST_LAP_SEASON) {
    body = <p className="text-sm text-ink-2">{t("races.story.noLapsBefore", { season: FIRST_LAP_SEASON })}</p>;
  } else if (story) {
    body = (
      <>
        <Summary story={story} season={season} provisional={data.provisional} />
        <div className="mt-6 border-t border-line pt-6">
          <ErrorBoundary titleAs="p">
            <Suspense fallback={<Skeleton className="h-96 w-full" />}>
              <RaceCharts story={story} />
            </Suspense>
          </ErrorBoundary>
        </div>
      </>
    );
  } else if (data && !data.provisional) {
    body = <p className="text-sm text-ink-2">{t("races.story.noLaps")}</p>;
  } else if (!requested) {
    body = (
      <div className="flex flex-col items-start gap-4">
        <p className="max-w-prose text-sm text-ink-2">{t("races.story.intro")}</p>
        <button
          type="button"
          onClick={start(() => setRequested(true))}
          className="inline-flex h-10 items-center gap-2 rounded-panel border border-line-strong px-4 text-sm font-medium text-ink hover:bg-surface-3 transition-colors duration-150"
        >
          <LuChartLine className="size-4" aria-hidden /> {t("races.story.load")}
        </button>
      </div>
    );
  } else if (data) {
    body = (
      <>
        <p className="font-semibold text-ink">{t("races.story.notPublished")}</p>
        <p className="mt-1 max-w-prose text-sm text-ink-2">{t("races.story.notPublishedMessage")}</p>
      </>
    );
  } else if (error && !isFetching) {
    body = (
      <ErrorState
        title={t("races.story.error")}
        message={progress ? t("races.story.errorKept", progress) : undefined}
        onRetry={start(refetch)}
      />
    );
  } else {
    body = <Progress progress={progress} />;
  }

  // Announced once per state, not per loaded part.
  const announcement = !requested
    ? ""
    : story
      ? t("races.story.ready")
      : data
        ? t(data.provisional ? "races.story.notPublished" : "races.story.noLaps")
        : isFetching
          ? t("races.story.loading")
          : "";

  return (
    <Card title={t("races.story.title")}>
      <p role="status" className="sr-only">
        {announcement}
      </p>
      <div ref={bodyRef} tabIndex={-1} className="outline-none">
        {body}
      </div>
    </Card>
  );
}

export default RaceStory;
