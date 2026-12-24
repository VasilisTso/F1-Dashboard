import { useId, useMemo, useState, useSyncExternalStore } from "react";
import { useSearchParams } from "react-router-dom";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, usePlotArea } from "recharts";
import { useI18n } from "../i18n/LanguageContext";
import {
  countLeadChanges,
  driverFacts,
  formatDuration,
  paceRange,
  pickPace,
  pickSelected,
  pickShown,
} from "../lib/raceStory";
import { FinishCell, TeamStripe } from "./ui";

// Lines stay neutral, as in ProgressionChart: the winner is sector purple, the followed driver is
// solid ink, the compared one dashed, the rest recede. Names, not colours, carry identity.
const DASH = "6 4";
const chartClass =
  "[&_.recharts-cartesian-axis-tick-value]:fill-ink-3 [&_.recharts-cartesian-axis-tick-value]:text-xs [&_.recharts-cartesian-grid_line]:stroke-line [&_.recharts-tooltip-cursor]:stroke-line-strong";
const tooltipClass = "rounded-panel border border-line-strong bg-surface-2 px-3 py-2 text-sm shadow-raised";

const shorten = (name) => (name.length > 10 ? `${name.slice(0, 9)}…` : name);
const lapTicks = (lapCount) => {
  const step = lapCount > 40 ? 10 : 5;
  return Array.from({ length: Math.floor(lapCount / step) }, (_, i) => (i + 1) * step);
};

const wideQuery = "(min-width: 640px)";
const subscribeWide = (onChange) => {
  const media = window.matchMedia(wideQuery);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
};
const useIsWide = () => useSyncExternalStore(subscribeWide, () => window.matchMedia(wideQuery).matches);

// "P3", or the pit lane code the result table uses.
const useStartLabel = () => {
  const { t } = useI18n();
  return (driver) => (driver.grid ? `P${driver.grid}` : t("races.race.pitLaneShort"));
};

function Section({ title, summary, hint, children }) {
  return (
    <section className="border-t border-line pt-6 first:border-0 first:pt-0">
      <h3 className="font-display text-lg uppercase text-ink">{title}</h3>
      <div className="mt-2 mb-4 max-w-prose space-y-1 text-sm text-ink-2">
        {summary.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
      {children}
      {hint && <p className="mt-3 max-w-prose text-xs text-ink-3">{hint}</p>}
    </section>
  );
}

// How a selected driver's line is drawn, shown next to their name.
function LineKey({ dashed }) {
  return (
    <svg aria-hidden viewBox="0 0 20 4" className="h-1 w-5 shrink-0 text-ink">
      <line x1="0" x2="20" y1="2" y2="2" stroke="currentColor" strokeWidth="2.5" strokeDasharray={dashed ? DASH : undefined} />
    </svg>
  );
}

// The rows are only built once opened: a full race is over a thousand cells.
function LapTable({ label, drivers, laps, cell }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <details className="mt-4 border-t border-line" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="cursor-pointer py-2.5 text-sm font-medium text-ink-2 hover:text-ink">
        {t("races.story.charts.showTable")}
      </summary>
      {open && (
        <div role="region" aria-label={label} tabIndex={0} className="max-h-80 overflow-auto border-t border-line">
          <table className="w-full text-sm">
            <thead className="sticky top-0 z-10 bg-surface-2">
              <tr>
                <th scope="col" className="label-caps px-3 py-2 text-left">
                  {t("races.story.charts.lap")}
                </th>
                {drivers.map((d) => (
                  <th key={d.id} scope="col" className="label-caps whitespace-nowrap px-3 py-2 text-right">
                    <abbr title={d.name} className="no-underline">
                      {d.short}
                    </abbr>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {laps.map((lap) => (
                <tr key={lap}>
                  <th scope="row" className="px-3 py-2 text-left font-medium text-ink">
                    {lap || t("races.story.charts.grid")}
                  </th>
                  {drivers.map((d) => (
                    <td key={d.id} className="whitespace-nowrap px-3 py-2 text-right text-ink">
                      {cell(d, lap) ?? <span className="text-ink-3">–</span>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </details>
  );
}

/* ----- Positions ----- */

// Names beside the line ends. Finishers line up at the right edge; a selected driver who stopped
// early is named over the end of their line. Where two lines end on one position, the later lap wins.
function EndLabels({ drivers, selected, lapCount, slots }) {
  const plot = usePlotArea();
  if (!plot) return null;
  const taken = new Set();
  const labels = [];
  for (const d of [...drivers].sort((a, b) => b.lastLap - a.lastLap)) {
    const end = d.positions.at(-1);
    const chosen = selected.includes(d);
    const early = d.stopped;
    if (early ? !chosen : taken.has(end.pos)) continue;
    if (!early) taken.add(end.pos);
    labels.push({ d, early, chosen, ...end });
  }
  return labels.map(({ d, early, chosen, lap, pos }) => (
    <text
      key={d.id}
      x={early ? plot.x + (lap / lapCount) * plot.width : plot.x + plot.width + 8}
      y={plot.y + ((pos - 0.5) / slots) * plot.height}
      // Over the line's end, or under it in P1 where there is no room above.
      dy={!early ? 4 : pos === 1 ? 18 : -8}
      textAnchor={early && lap > lapCount / 2 ? "end" : "start"}
      strokeWidth={4}
      paintOrder="stroke"
      className={`stroke-surface-2 text-xs ${chosen ? "fill-ink font-bold" : "fill-ink-2 font-medium"}`}
    >
      {shorten(d.short)}
    </text>
  ));
}

function PositionTooltip({ active, payload, label, drivers, selected }) {
  const { t } = useI18n();
  const row = active && payload?.[0]?.payload;
  if (!row) return null;
  const order = drivers.filter((d) => row[d.id]).sort((a, b) => row[a.id] - row[b.id]);
  return (
    <div className={tooltipClass}>
      <p className="mb-1 font-display text-lg text-ink">
        {label ? t("races.story.charts.lapN", { lap: label }) : t("races.story.charts.grid")}
      </p>
      <ol className={order.length > 10 ? "columns-2 gap-4" : ""}>
        {order.map((d) => (
          <li key={d.id} className="flex items-center gap-2 py-0.5">
            <span className="w-6 text-right font-semibold text-ink">{row[d.id]}</span>
            <TeamStripe constructorId={d.constructorId} className="h-3.5" />
            <span className={selected.includes(d) ? "font-bold text-ink" : "text-ink-2"}>{shorten(d.short)}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Positions({ story, drivers, selected, onToggle }) {
  const { t, fmt } = useI18n();
  const startLabel = useStartLabel();
  const { lapCount } = story;
  const [a, b] = selected;
  const winner = story.drivers.find((d) => d.classified && d.finish === 1);
  const resultLabel = (d) => (d.classified ? `P${d.finish}` : t(`common.outcome.${d.positionText}`));

  const rows = useMemo(() => {
    const out = Array.from({ length: lapCount + 1 }, (_, lap) => ({ lap }));
    for (const d of drivers) for (const { lap, pos } of d.positions) out[lap][d.id] = pos;
    return out;
  }, [drivers, lapCount]);
  // Sized to the whole field, so the scale holds when lines are added.
  const slots = useMemo(() => Math.max(...story.drivers.flatMap((d) => d.positions.map((p) => p.pos))), [story]);
  const leadChanges = useMemo(() => countLeadChanges(story.drivers, lapCount), [story, lapCount]);

  const summary = selected.length
    ? selected.map((d) => {
        const { best, worst } = driverFacts(d);
        const vars = { name: d.name, start: startLabel(d), best, worst, result: resultLabel(d) };
        return t(best ? "races.story.positions.driver" : "races.story.positions.driverNoLaps", vars);
      })
    : [
        winner && t(winner.grid ? "races.story.positions.wonFrom" : "races.story.positions.wonFromPits", winner),
        t("races.story.positions.leadChanges", { count: leadChanges, n: fmt.number(leadChanges) }),
      ].filter(Boolean);

  const tone = (d) => {
    if (d === a || d === b) return "text-ink";
    if (d === winner) return "text-best";
    return a ? "text-ink-3 opacity-30" : "text-ink-3 opacity-70";
  };
  const weight = (d) => (d === a || d === b ? 2 : d === winner ? 1 : 0);
  const title = t("races.story.positions.title");
  const absent = story.drivers.filter((d) => !d.started);

  return (
    <Section title={title} summary={summary} hint={t("races.story.positions.hint")}>
      <div className={`h-96 sm:h-[30rem] ${chartClass}`}>
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 320, height: 384 }}>
          <LineChart data={rows} margin={{ top: 4, right: 76, bottom: 0, left: 0 }} aria-label={`${title}. ${summary.join(" ")}`}>
            <CartesianGrid vertical={false} />
            <XAxis
              dataKey="lap"
              type="number"
              domain={[0, lapCount]}
              ticks={[0, ...lapTicks(lapCount)]}
              tickLine={false}
              axisLine={false}
              tickFormatter={(lap) => lap || t("races.story.charts.grid")}
            />
            <YAxis
              type="number"
              reversed
              domain={[0.5, slots + 0.5]}
              ticks={[1, 5, 10, 15, 20, 25].filter((n) => n <= slots)}
              interval={0}
              tickLine={false}
              axisLine={false}
              tickFormatter={(pos) => `P${pos}`}
              width={36}
            />
            <Tooltip content={<PositionTooltip drivers={drivers} selected={selected} />} isAnimationActive={false} />
            {/* The winner and the selected drivers are drawn last so they sit on top. */}
            {[...drivers]
              .sort((x, y) => weight(x) - weight(y))
              .map((d) => (
                <Line
                  key={d.id}
                  dataKey={d.id}
                  name={d.name}
                  type="linear"
                  stroke="currentColor"
                  className={tone(d)}
                  strokeWidth={weight(d) ? 2.5 : 1.5}
                  strokeDasharray={d === b ? DASH : undefined}
                  connectNulls
                  // Only where a line stops before the finish.
                  dot={({ key, cx, cy, index }) =>
                    d.stopped && index === d.positions.at(-1).lap && cy != null ? (
                      <circle key={key} cx={cx} cy={cy} r={3.5} fill="currentColor" />
                    ) : (
                      <g key={key} />
                    )
                  }
                  activeDot={weight(d) ? { r: 4, strokeWidth: 2, className: `stroke-surface-2 ${tone(d)}` } : false}
                  isAnimationActive={false}
                />
              ))}
            <EndLabels drivers={drivers} selected={selected} lapCount={lapCount} slots={slots} />
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* Legend: the official result. Selecting a row follows its line. */}
      <p className="label-caps mt-4 mb-2">{t("races.story.positions.result")}</p>
      <ol className="gap-x-6 @2xl:columns-2 @5xl:columns-3">
        {drivers.map((d) => (
          <li key={d.id} className="break-inside-avoid border-b border-line">
            <button
              type="button"
              aria-pressed={selected.includes(d)}
              onClick={() => onToggle(d.id)}
              className={`flex min-h-10 w-full items-center gap-2 px-2 py-1.5 text-left text-sm transition-colors duration-150 hover:bg-surface-3 ${
                selected.includes(d) ? "bg-surface-3" : ""
              }`}
            >
              <span className="w-9 shrink-0 text-right">
                <FinishCell result={{ position: d.finish, positionText: d.positionText }} />
              </span>
              <TeamStripe constructorId={d.constructorId} className="h-6" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium text-ink">{d.name}</span>
                {!d.lastLap && <span className="block text-xs text-ink-2">{t("races.story.charts.noLaps")}</span>}
              </span>
              {selected.includes(d) && <LineKey dashed={d === b} />}
              <span className="shrink-0 text-xs text-ink-2">
                {t("races.story.positions.from", { start: startLabel(d) })}
              </span>
            </button>
          </li>
        ))}
      </ol>
      {absent.length > 0 && (
        <p className="mt-3 text-xs text-ink-3">
          {t("races.story.charts.didNotStart", { names: absent.map((d) => d.name).join(", ") })}
        </p>
      )}

      <LapTable
        label={title}
        drivers={drivers}
        laps={rows.map((r) => r.lap)}
        cell={(d, lap) => rows[lap][d.id] && (lap || d.grid ? rows[lap][d.id] : t("races.race.pitLaneShort"))}
      />
    </Section>
  );
}

/* ----- Stops and stints ----- */

// A real table, so the chart is its own text version: bars are decorative, the stops are written out.
function Stints({ story, drivers, selected }) {
  const { t } = useI18n();
  const { lapCount } = story;
  const shortest = useMemo(
    () =>
      story.drivers
        .flatMap((d) => d.stops.filter((s) => s.ms).map((s) => ({ ...s, name: d.name })))
        .sort((x, y) => x.ms - y.ms)[0],
    [story]
  );
  const summary = shortest
    ? [
        t("races.story.stints.shortest", {
          name: shortest.name,
          time: formatDuration(shortest.ms),
          lap: shortest.lap,
        }),
      ]
    : [];
  return (
    <Section title={t("races.story.stints.title")} summary={summary} hint={t("races.story.stints.hint")}>
      <table className="w-full table-fixed text-sm">
        <thead>
          <tr className="border-b border-line text-left">
            <th scope="col" className="label-caps w-24 pb-2 sm:w-48">
              {t("races.story.charts.driver")}
            </th>
            <th scope="col" className="label-caps pb-2">
              <span className="flex justify-between gap-2">
                <span aria-hidden>1</span>
                <span>{t("races.story.stints.stints")}</span>
                <span aria-hidden>{lapCount}</span>
              </span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {drivers.map((d) => {
            const chosen = selected.includes(d);
            return (
              <tr key={d.id} className="align-top">
                <th scope="row" className={`py-2.5 pr-3 text-left ${chosen ? "font-bold" : "font-medium"} text-ink`}>
                  <span className="flex items-center gap-2">
                    <TeamStripe constructorId={d.constructorId} className="h-5" />
                    <span className="truncate sm:hidden" aria-hidden>
                      {d.short}
                    </span>
                    <span className="sr-only sm:not-sr-only sm:truncate">{d.name}</span>
                  </span>
                </th>
                <td className="py-2.5">
                  {d.lastLap > 0 && (
                    <div aria-hidden className="relative mt-1 h-3">
                      {d.stints.map(({ from, to }) => (
                        <span
                          key={from}
                          className={`absolute inset-y-0 rounded-xs ${chosen ? "bg-ink" : "bg-ink-3"}`}
                          style={{ left: `${((from - 1) / lapCount) * 100}%`, width: `calc(${((to - from + 1) / lapCount) * 100}% - 2px)` }}
                        />
                      ))}
                    </div>
                  )}
                  {d.stops.length > 0 ? (
                    <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-ink-2">
                      {d.stops.map((s, i) => (
                        <li key={i} className="whitespace-nowrap">
                          {t("races.story.charts.lapN", { lap: s.lap })}{" "}
                          <span className={s.long ? "text-ink-3" : "font-semibold text-ink"}>
                            {s.ms ? formatDuration(s.ms) : t("races.story.stints.noTime")}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1.5 text-xs text-ink-3">
                      {t(d.lastLap ? "races.story.stints.none" : "races.story.charts.noLaps")}
                    </p>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Section>
  );
}

/* ----- Pace ----- */

function PaceTooltip({ active, payload, label, drivers }) {
  const { t } = useI18n();
  if (!active || !payload?.length) return null;
  return (
    <div className={tooltipClass}>
      <p className="mb-1 font-display text-lg text-ink">{t("races.story.charts.lapN", { lap: label })}</p>
      <ul>
        {drivers.map((d, i) => {
          const ms = d.times[label - 1];
          return (
            <li key={d.id} className="flex items-center gap-2 py-0.5">
              <LineKey dashed={i === 1} />
              <span className="flex-1 text-ink-2">{shorten(d.short)}</span>
              <span className="font-semibold text-ink">{ms ? formatDuration(ms) : "–"}</span>
              {d.stops.some((s) => s.lap === label) && (
                <span className="text-xs text-ink-2">{t("races.story.pace.pit")}</span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Pace({ story, selected }) {
  const { t } = useI18n();
  const drivers = pickPace(story.drivers, selected);
  const range = paceRange(drivers);
  const title = t("races.story.pace.title");
  const summary = drivers.map((d) => {
    const { fastest, median } = driverFacts(d);
    return fastest
      ? t("races.story.pace.driver", {
          name: d.name,
          fastest: formatDuration(fastest.ms),
          lap: fastest.lap,
          median: formatDuration(median),
        })
      : t("races.story.pace.driverNone", { name: d.name });
  });
  if (!range) return <Section title={title} summary={summary} />;

  // Whole-second gridlines around the normal laps.
  const span = (range.max - range.min) / 1000;
  const step = 1000 * ([1, 2, 5, 10, 15, 30].find((s) => span / s <= 6) ?? 60);
  const bottom = Math.floor(range.min / step) * step;
  const top = Math.ceil(range.max / step) * step;
  const ticks = Array.from({ length: (top - bottom) / step + 1 }, (_, i) => bottom + i * step);
  const offScale = drivers.some((d) => d.times.some((ms) => ms > top));
  const rows = Array.from({ length: story.lapCount }, (_, i) => ({
    lap: i + 1,
    ...Object.fromEntries(drivers.map((d) => [d.id, d.times[i] ? Math.min(d.times[i], top) : null])),
  }));
  const tick = (ms) => formatDuration(ms).replace(/\.\d+$/, "");

  const marker = (d) =>
    function Marker({ key, cx, cy, index }) {
      const ms = d.times[index];
      if (!ms || cy == null) return <g key={key} />;
      if (ms > top) return <path key={key} d={`M${cx - 5} ${cy + 9}h10l-5 -9z`} fill="currentColor" />;
      if (!d.stops.some((s) => s.lap === index + 1)) return <g key={key} />;
      return <circle key={key} cx={cx} cy={cy} r={4} fill="currentColor" strokeWidth={2} className="stroke-surface-2" />;
    };

  return (
    <Section
      title={title}
      summary={summary}
      hint={[
        t("races.story.pace.hint"),
        offScale && t("races.story.pace.offScale", { max: tick(top) }),
        t("races.story.pace.choose"),
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <ul className="mb-3 flex flex-wrap gap-x-6 gap-y-1 text-sm">
        {drivers.map((d, i) => (
          <li key={d.id} className="flex items-center gap-2">
            <LineKey dashed={i === 1} />
            <TeamStripe constructorId={d.constructorId} className="h-4" />
            <span className="font-medium text-ink">{d.name}</span>
          </li>
        ))}
      </ul>
      <div className={`h-64 sm:h-80 ${chartClass}`}>
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 320, height: 256 }}>
          <LineChart data={rows} margin={{ top: 8, right: 12, bottom: 0, left: 0 }} aria-label={`${title}. ${summary.join(" ")}`}>
            <CartesianGrid vertical={false} />
            <XAxis
              dataKey="lap"
              type="number"
              domain={[1, story.lapCount]}
              ticks={[1, ...lapTicks(story.lapCount)]}
              tickLine={false}
              axisLine={false}
            />
            <YAxis
              type="number"
              domain={[bottom, top]}
              ticks={ticks}
              interval={0}
              tickLine={false}
              axisLine={false}
              tickFormatter={tick}
              width={44}
            />
            <Tooltip content={<PaceTooltip drivers={drivers} />} isAnimationActive={false} />
            {drivers.map((d, i) => (
              <Line
                key={d.id}
                dataKey={d.id}
                name={d.name}
                type="linear"
                stroke="currentColor"
                className={i ? "text-ink-2" : "text-ink"}
                strokeWidth={2}
                strokeDasharray={i ? DASH : undefined}
                dot={marker(d)}
                activeDot={{ r: 4, strokeWidth: 2, className: `stroke-surface-2 ${i ? "text-ink-2" : "text-ink"}` }}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <LapTable
        label={title}
        drivers={drivers}
        laps={rows.map((r) => r.lap)}
        cell={(d, lap) =>
          d.times[lap - 1] && (
            <>
              {d.stops.some((s) => s.lap === lap) && (
                <span className="mr-2 text-xs text-ink-2">{t("races.story.pace.pit")}</span>
              )}
              {formatDuration(d.times[lap - 1])}
            </>
          )
        }
      />
    </Section>
  );
}

/* ----- All three, sharing one choice of drivers ----- */

function DriverSelect({ label, value, options, onChange, disabled }) {
  const { t } = useI18n();
  const id = useId();
  return (
    <div className="min-w-0 flex-1 basis-32 sm:max-w-60">
      <label htmlFor={id} className="label-caps mb-1.5 block">
        {label}
      </label>
      <select
        id={id}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className="h-10 w-full rounded-panel border border-line-strong bg-surface-2 px-3 text-sm text-ink hover:border-ink-3 disabled:text-ink-3"
      >
        <option value="">{t("races.story.charts.nobody")}</option>
        {options.map((d) => (
          <option key={d.id} value={d.id}>
            {d.name}
          </option>
        ))}
      </select>
    </div>
  );
}

function RaceCharts({ story }) {
  const { t } = useI18n();
  const isWide = useIsWide();
  const [showAll, setShowAll] = useState(false);
  // The choice lives in the URL (`?a=norris&b=piastri`), so a comparison can be shared.
  const [params, setParams] = useSearchParams();
  const selected = pickSelected(story.drivers, [params.get("a"), params.get("b")]);
  const [a, b] = selected;
  const started = useMemo(() => story.drivers.filter((d) => d.started), [story]);
  const few = pickShown(story, selected);
  const drivers = isWide || showAll ? started : few;

  const select = (ids) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        const [first, second] = ids.filter(Boolean);
        for (const [key, id] of [["a", first], ["b", second]]) {
          if (id) next.set(key, id);
          else next.delete(key);
        }
        return next;
      },
      { replace: true, preventScrollReset: true }
    );
  // From the list: a selected driver is dropped, a new one is followed, then compared.
  const toggle = (id) =>
    select(selected.some((d) => d.id === id) ? selected.map((d) => d.id).filter((s) => s !== id) : [a?.id ?? id, a && id]);

  return (
    <div className="@container space-y-8">
      <div className="flex flex-wrap items-end gap-3">
        <DriverSelect
          label={t("races.story.charts.follow")}
          value={a?.id ?? ""}
          options={started}
          onChange={(id) => select([id, b?.id !== id && b?.id])}
        />
        <DriverSelect
          label={t("races.story.charts.compare")}
          value={b?.id ?? ""}
          options={started.filter((d) => d !== a)}
          disabled={!a}
          onChange={(id) => select([a.id, id])}
        />
        {!isWide && few.length < started.length + (showAll ? 1 : 0) && (
          <button
            type="button"
            onClick={() => setShowAll(!showAll)}
            className="h-10 w-full rounded-panel border border-line-strong px-4 text-sm font-medium text-ink hover:bg-surface-3 transition-colors duration-150"
          >
            {showAll ? t("races.story.charts.showFewer") : t("races.story.charts.showAll", { n: started.length })}
          </button>
        )}
      </div>
      <Positions story={story} drivers={drivers} selected={selected} onToggle={toggle} />
      {story.summary.stops && <Stints story={story} drivers={drivers} selected={selected} />}
      <Pace story={story} selected={selected} />
    </div>
  );
}

export default RaceCharts;
