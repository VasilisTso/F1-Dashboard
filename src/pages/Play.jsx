import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useReducedMotion } from "motion/react";
import { LuArrowRight, LuArrowUp, LuCheck, LuLock, LuShare2, LuShuffle } from "react-icons/lu";
import { Card, PageHeader, Skeleton, StatGrid, StatTile } from "../components/ui";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { SITE_URL } from "../hooks/useCanonical";
import { useNow } from "../hooks/useNow";
import { useI18n } from "../i18n/LanguageContext";
import { useDataLabels } from "../i18n/data";
import { circuitLayout } from "../lib/circuits";
import { countryFlag } from "../lib/countries";
import {
  CIRCUITS,
  HINT_AFTER,
  decadeOf,
  isClockwise,
  MAX_GUESSES,
  compass,
  currentStreak,
  dailyCircuit,
  dayNumber,
  gameState,
  loadSave,
  nextPuzzleAt,
  puzzleNumber,
  randomCircuit,
  recordResult,
  revealFraction,
  revealStart,
  searchCircuits,
  shareSquares,
  writeSave,
} from "../lib/play";

// Start/finish tick length, in viewBox units (the longest side is 1000), as in CircuitMap.
const TICK = 80;

const primaryButton =
  "inline-flex h-10 items-center justify-center gap-2 rounded-panel bg-accent px-4 text-sm font-semibold text-on-accent transition-[filter] duration-150 hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50";

// "Monza, Italy" with the flag, country localised.
function usePlace() {
  const labels = useDataLabels();
  return (c) => `${countryFlag(c.country)} ${c.locality}, ${labels.country(c.country)}`.trim();
}

// ---- Outline ---------------------------------------------------------------

// The circuit's layout file (shared cache with CircuitMap); undefined until it loads.
function useLayout(id) {
  const load = circuitLayout(id);
  return useQuery({
    queryKey: ["circuitLayout", id],
    queryFn: load,
    enabled: !!load,
    staleTime: Infinity,
    gcTime: Infinity,
  }).data;
}

// The track drawn as one dash of a repeating pattern (pathLength 100): the dash grows with each
// guess from a seeded point on the lap, forwards or backwards, and covers the whole loop once the
// game is over. Growing backwards moves the dash's start while its end stays put; dasharray and
// dashoffset share one transition, so the end doesn't wobble.
function Outline({ id, salt, fraction, showStart, done }) {
  const { t } = useI18n();
  const reduce = useReducedMotion();
  const data = useLayout(id);
  const shown = fraction * 100;
  const { offset, reverse } = revealStart(id, salt);
  const from = reverse ? offset * 100 - shown : offset * 100;
  const label = done
    ? t("play.outlineFull", { name: CIRCUITS[id].name })
    : t("play.outline", { percent: Math.round(shown) });

  return (
    <div className="relative aspect-square w-full rounded-panel border border-line bg-surface-1/40 p-6 text-ink sm:p-10">
      {data ? (
        <svg viewBox={data.viewBox} role="img" aria-label={label} className="size-full">
          <path
            d={data.d}
            pathLength={100}
            fill="none"
            stroke="currentColor"
            // In viewBox units: a non-scaling stroke measures dashes in screen pixels and breaks
            // pathLength, so the reveal would draw the wrong share of the lap (or none of it).
            strokeWidth={7}
            strokeLinejoin="round"
            strokeLinecap="round"
            strokeDasharray={`${shown} ${100 - shown}`}
            strokeDashoffset={100 - from}
            style={{
              transition: reduce
                ? "none"
                : "stroke-dasharray 700ms var(--ease-out-expo), stroke-dashoffset 700ms var(--ease-out-expo)",
            }}
          />
          {(showStart || done) && (
            // Start/finish line across the track, and a chevron just past it pointing the way the cars go.
            <g
              transform={`translate(${data.start[0]} ${data.start[1]}) rotate(${data.start[2]})`}
              className="stroke-accent-ink"
              fill="none"
              strokeWidth={4}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line y1={-TICK / 2} y2={TICK / 2} vectorEffect="non-scaling-stroke" />
              <path d={`M${TICK * 0.45} ${-TICK * 0.22}L${TICK * 0.7} 0L${TICK * 0.45} ${TICK * 0.22}`} vectorEffect="non-scaling-stroke" />
            </g>
          )}
        </svg>
      ) : (
        <>
          <span className="sr-only" role="status">
            {t("play.loadingOutline")}
          </span>
          <Skeleton className="size-full" />
        </>
      )}
    </div>
  );
}

// ---- Hints -----------------------------------------------------------------

function Hints({ id, wrong, done }) {
  const { t, fmt } = useI18n();
  const layout = useLayout(id);
  const c = CIRCUITS[id];
  const hints = [
    { key: "era", value: t("play.hints.eraValue", { decade: decadeOf(c.firstYear), year: c.latest?.season ?? c.firstYear }) },
    {
      key: "length",
      value: layout && t("play.hints.lengthValue", { km: fmt.number(layout.length / 1000, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) }),
    },
    {
      key: "start",
      value:
        layout &&
        t("play.hints.startValue", { direction: t(`play.hints.${isClockwise(layout.d) ? "clockwise" : "anticlockwise"}`) }),
    },
  ];
  return (
    <div className="mt-5">
      <h2 className="label-caps">{t("play.hints.title")}</h2>
      <dl className="mt-2 divide-y divide-line">
        {hints.map(({ key, value }) => {
          const left = HINT_AFTER[key] - wrong;
          const open = done || left <= 0;
          return (
            <div key={key} className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2">
              <dt className="text-sm text-ink-2">{t(`play.hints.${key}`)}</dt>
              <dd className={open ? "font-semibold text-ink" : "flex items-center gap-1.5 text-xs text-ink-3"}>
                {open ? (
                  (value ?? <Skeleton className="h-4 w-20" />)
                ) : (
                  <>
                    <LuLock className="size-3.5" aria-hidden />
                    {t("play.hints.locked", { count: left, n: left })}
                  </>
                )}
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}

// ---- Guesses ---------------------------------------------------------------

function GuessList({ results }) {
  const { t, fmt } = useI18n();
  const place = usePlace();
  return (
    <ol className="flex flex-col gap-2" aria-label={t("play.guesses")}>
      {Array.from({ length: MAX_GUESSES }, (_, i) => {
        const r = results[i];
        if (!r) {
          return (
            <li
              key={i}
              aria-hidden
              className="flex h-14 items-center rounded-panel border border-dashed border-line px-3 font-display text-lg text-ink-3"
            >
              {i + 1}
            </li>
          );
        }
        const c = CIRCUITS[r.id];
        const direction = t(`play.direction.${compass(r.bearing)}`);
        return (
          <li
            key={r.id}
            className={`flex min-h-14 items-center gap-3 rounded-panel border px-3 py-2 ${
              r.correct ? "border-gain bg-gain/10" : "border-line bg-surface-3"
            }`}
          >
            <span className="w-4 shrink-0 font-display text-lg text-ink-3">{i + 1}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-ink">{c.name}</span>
              <span className="block truncate text-xs text-ink-2">{place(c)}</span>
            </span>
            {r.correct ? (
              <span className="flex shrink-0 items-center gap-1 text-sm font-semibold text-gain">
                <LuCheck className="size-4" aria-hidden />
                {t("play.correct")}
              </span>
            ) : (
              <span className="flex shrink-0 items-center gap-1.5 text-right text-sm font-semibold text-ink">
                <span>{t("play.away", { km: fmt.number(r.km), direction })}</span>
                <LuArrowUp className="size-4 text-accent-ink" style={{ transform: `rotate(${r.bearing}deg)` }} aria-hidden />
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

// Accessible combobox (ARIA 1.2 list autocomplete): type to filter, arrow keys to move,
// Enter or click to choose, Enter again (or the button) to guess, Escape to close.
function GuessInput({ exclude, guessNo, onGuess }) {
  const { t } = useI18n();
  const labels = useDataLabels();
  const place = usePlace();
  const inputId = useId();
  const listId = useId();
  const errorId = useId();
  const listRef = useRef(null);
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [error, setError] = useState("");

  const matches = useMemo(
    () => (picked ? [] : searchCircuits(query, { exclude, country: labels.country })),
    [query, picked, exclude, labels]
  );
  const expanded = open && matches.length > 0;
  const noMatch = open && !picked && query.trim() !== "" && matches.length === 0;

  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [active, expanded]);

  const choose = (id) => {
    setPicked(id);
    setQuery(CIRCUITS[id].name);
    setOpen(false);
    setError("");
  };

  const submit = () => {
    const id = picked ?? (expanded ? matches[active] : null);
    if (!id) {
      setError(t("play.guess.pickFirst"));
      return;
    }
    onGuess(id);
    setQuery("");
    setPicked(null);
    setActive(0);
    setOpen(false);
    setError("");
  };

  const onKeyDown = (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!expanded) {
        setOpen(true);
        return;
      }
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActive((a) => (a + step + matches.length) % matches.length);
    } else if (e.key === "Enter" && expanded) {
      e.preventDefault();
      choose(matches[active]);
    } else if (e.key === "Escape") {
      if (expanded) setOpen(false);
      else {
        setQuery("");
        setPicked(null);
      }
    }
  };

  return (
    <form
      className="mt-4"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={inputId} className="label-caps">
          {t("play.guess.label")}
        </label>
        <span className="text-xs text-ink-2">{t("play.guess.count", { n: guessNo, max: MAX_GUESSES })}</span>
      </div>
      <div className="mt-2 flex gap-2">
        <div className="relative min-w-0 flex-1">
          <input
            id={inputId}
            type="text"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={expanded}
            aria-controls={listId}
            aria-activedescendant={expanded ? `${listId}-${active}` : undefined}
            aria-describedby={error ? errorId : undefined}
            aria-invalid={error ? true : undefined}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            placeholder={t("play.guess.placeholder")}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPicked(null);
              setActive(0);
              setOpen(true);
              setError("");
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => setOpen(false)}
            onKeyDown={onKeyDown}
            className="h-11 w-full rounded-panel border border-line-strong bg-surface-1 px-3 text-base text-ink placeholder:text-ink-3 focus:border-ink-2"
          />
          <ul
            ref={listRef}
            id={listId}
            role="listbox"
            aria-label={t("play.guess.label")}
            hidden={!expanded}
            className="absolute inset-x-0 top-full z-20 mt-1 max-h-72 overflow-y-auto rounded-panel border border-line-strong bg-surface-2 py-1 shadow-raised"
          >
            {matches.map((id, i) => {
              const c = CIRCUITS[id];
              return (
                <li
                  key={id}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={i === active}
                  // Keep focus in the input, so the list doesn't close before the click lands.
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => choose(id)}
                  onMouseMove={() => setActive(i)}
                  className={`flex cursor-pointer flex-col justify-center px-3 py-2 min-h-11 ${i === active ? "bg-surface-3" : ""}`}
                >
                  <span className="text-sm font-medium text-ink">{c.name}</span>
                  <span className="text-xs text-ink-2">{place(c)}</span>
                </li>
              );
            })}
          </ul>
        </div>
        <button type="submit" className={primaryButton}>
          {t("play.guess.submit")}
        </button>
      </div>
      <p className="sr-only" role="status">
        {expanded ? t("play.guess.results", { count: matches.length }) : noMatch ? t("play.guess.noMatch", { query }) : ""}
      </p>
      {noMatch && (
        <p className="mt-2 text-sm text-ink-2" aria-hidden>
          {t("play.guess.noMatch", { query })}
        </p>
      )}
      {error && (
        <p id={errorId} className="mt-2 text-sm text-danger">
          {error}
        </p>
      )}
    </form>
  );
}

// ---- End of game -----------------------------------------------------------

function NextPuzzle({ day }) {
  const { t } = useI18n();
  const now = useNow(1000);
  const left = Math.max(0, Math.floor((nextPuzzleAt(day) - now) / 1000));
  const hms = [Math.floor(left / 3600), Math.floor(left / 60) % 60, left % 60].map((n) => String(n).padStart(2, "0")).join(":");
  return (
    <div>
      <p className="label-caps">{t("play.end.next")}</p>
      <p className="mt-1 font-display text-3xl text-ink tabular-nums">{hms}</p>
    </div>
  );
}

function ShareButton({ text }) {
  const { t } = useI18n();
  const [status, setStatus] = useState("");
  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ text });
        return;
      } catch (e) {
        if (e?.name === "AbortError") return;
        // Sharing unavailable here: fall back to the clipboard.
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      setStatus(t("play.end.copied"));
    } catch {
      setStatus(t("play.end.copyFailed"));
    }
  };
  return (
    <div>
      <button type="button" onClick={share} className={primaryButton}>
        <LuShare2 className="size-4" aria-hidden />
        {t("play.end.share")}
      </button>
      <p role="status" className="mt-2 min-h-5 text-xs text-ink-2">
        {status}
      </p>
    </div>
  );
}

function EndPanel({ id, won, guessCount, daily, onAnother, takeFocus }) {
  const { t } = useI18n();
  const place = usePlace();
  const headingRef = useRef(null);
  const c = CIRCUITS[id];
  // When the last guess ends the game, the input goes away: move focus to the result instead.
  // Not on a reload of a finished game, where nothing had focus.
  useEffect(() => {
    if (takeFocus) headingRef.current?.focus();
  }, [takeFocus]);
  return (
    <div className="mt-5 border-t border-line pt-5">
      <h2 ref={headingRef} tabIndex={-1} className={`font-display text-2xl uppercase ${won ? "text-gain" : "text-ink"}`}>
        {won ? t("play.end.won", { count: guessCount, n: guessCount }) : t("play.end.lost")}
      </h2>
      <p className="label-caps mt-4">{t("play.end.answer")}</p>
      <p className="mt-1 font-display text-xl uppercase text-ink text-balance">{c.name}</p>
      <p className="text-sm text-ink-2">{place(c)}</p>
      {c.latest && (
        <Link
          to={`/races/${c.latest.season}/${c.latest.round}`}
          className="-ml-2 mt-2 inline-flex h-10 items-center gap-1 rounded-panel px-2 text-sm font-medium text-ink-2 transition-colors duration-150 hover:bg-surface-3 hover:text-ink"
        >
          {t("play.end.latestRace", { season: c.latest.season })}
          <LuArrowRight className="size-4" aria-hidden />
        </Link>
      )}
      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        {daily ?? (
          <button type="button" onClick={onAnother} className={primaryButton}>
            <LuShuffle className="size-4" aria-hidden />
            {t("play.end.another")}
          </button>
        )}
      </div>
    </div>
  );
}

// ---- Game ------------------------------------------------------------------

// One round, daily or practice. The parent owns the guesses (and their storage).
function Game({ answerId, salt, guesses, onGuess, dailyFooter, onAnother }) {
  const { t, fmt } = useI18n();
  const { results, won, done, wrong } = gameState(guesses, answerId);
  const [announcement, setAnnouncement] = useState("");

  const guess = (id) => {
    const r = gameState([...guesses, id], answerId).results.at(-1);
    const name = CIRCUITS[id].name;
    setAnnouncement(
      r.correct
        ? t("play.rightLong", { name })
        : t("play.awayLong", { name, km: fmt.number(r.km), direction: t(`play.direction.${compass(r.bearing)}`) })
    );
    onGuess(id);
  };

  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <Card bodyClassName="p-4 sm:p-5">
        <Outline id={answerId} salt={salt} fraction={revealFraction(guesses.length, done)} showStart={wrong >= HINT_AFTER.start} done={done} />
        <Hints id={answerId} wrong={wrong} done={done} />
      </Card>
      <Card title={t("play.guesses")}>
        <GuessList results={results} />
        <p className="sr-only" role="status">
          {announcement}
        </p>
        {done ? (
          <EndPanel
            id={answerId}
            won={won}
            guessCount={guesses.length}
            daily={dailyFooter?.(results, won)}
            onAnother={onAnother}
            takeFocus={announcement !== ""}
          />
        ) : (
          <GuessInput exclude={guesses} guessNo={guesses.length + 1} onGuess={guess} />
        )}
      </Card>
    </div>
  );
}

// ---- Stats -----------------------------------------------------------------

function Stats({ stats, today, highlight }) {
  const { t } = useI18n();
  const max = Math.max(1, ...stats.dist);
  const winRate = stats.played ? Math.round((stats.wins / stats.played) * 100) : 0;
  return (
    <Card title={t("play.stats.title")} className="mt-6">
      <StatGrid className="grid-cols-2 sm:grid-cols-4">
        <StatTile label={t("play.stats.played")} value={stats.played} />
        <StatTile label={t("play.stats.winRate")} value={winRate} />
        <StatTile label={t("play.stats.streak")} value={currentStreak(stats, today)} />
        <StatTile label={t("play.stats.best")} value={stats.best} />
      </StatGrid>
      <h3 className="label-caps mt-6">{t("play.stats.distribution")}</h3>
      <ol className="mt-2 flex flex-col gap-1.5">
        {stats.dist.map((n, i) => (
          <li key={i} className="flex items-center gap-3">
            <span className="w-3 text-sm font-semibold text-ink-2" aria-hidden>
              {i + 1}
            </span>
            <span className="sr-only">{t("play.stats.distRow", { count: n, n, guess: i + 1 })}</span>
            <span className="flex-1" aria-hidden>
              <span
                className={`flex h-6 min-w-7 items-center justify-end rounded-sm px-2 text-xs font-semibold ${
                  highlight === i + 1 ? "bg-accent text-on-accent" : "bg-surface-3 text-ink"
                }`}
                style={{ width: `${(n / max) * 100}%` }}
              >
                {n}
              </span>
            </span>
          </li>
        ))}
      </ol>
    </Card>
  );
}

// ---- Page ------------------------------------------------------------------

function ModeSwitch({ mode, onChange }) {
  const { t } = useI18n();
  return (
    <div role="group" aria-label={t("play.mode.label")} className="flex rounded-panel border border-line-strong bg-surface-2 p-0.5">
      {["daily", "practice"].map((m) => (
        <button
          key={m}
          type="button"
          aria-pressed={mode === m}
          onClick={() => onChange(m)}
          className={`h-9 rounded-[4px] px-4 text-sm font-medium transition-colors duration-150 ${
            mode === m ? "bg-accent text-on-accent" : "text-ink-2 hover:bg-surface-3 hover:text-ink"
          }`}
        >
          {t(`play.mode.${m}`)}
        </button>
      ))}
    </div>
  );
}

export default function Play() {
  const { t, fmt } = useI18n();
  useDocumentTitle(t("play.title"));
  // Coarse clock: enough to roll over to the next puzzle at UTC midnight while the page is open.
  const today = dayNumber(useNow(5000));
  const [mode, setMode] = useState("daily");
  const [save, setSave] = useState(loadSave);
  // Practice reveals get a random salt, kept with the round so the outline holds still while playing.
  const newSalt = () => Math.floor(Math.random() * 2 ** 31);
  const [practice, setPractice] = useState(() => ({ id: randomCircuit(), salt: newSalt(), guesses: [] }));

  useEffect(() => {
    if (save.day != null) writeSave(save);
  }, [save]);

  // A save from an earlier day means today's puzzle hasn't been started.
  const daily = save.day === today ? save : { ...save, day: today, guesses: [], done: false };
  const answerId = dailyCircuit(today);
  const puzzleNo = puzzleNumber(today);

  const guessDaily = (id) =>
    setSave((prev) => {
      const base = prev.day === today ? prev : { ...prev, day: today, guesses: [], done: false };
      if (base.done || base.guesses.includes(id)) return prev;
      const guesses = [...base.guesses, id];
      const { won, done } = gameState(guesses, answerId);
      return { ...base, guesses, done, stats: done ? recordResult(base.stats, today, won, guesses.length) : base.stats };
    });

  const guessPractice = (id) =>
    setPractice((p) => (p.guesses.includes(id) || gameState(p.guesses, p.id).done ? p : { ...p, guesses: [...p.guesses, id] }));
  const nextPractice = () => setPractice((p) => ({ id: randomCircuit(p.id), salt: newSalt(), guesses: [] }));

  const dailyFooter = (results, won) => {
    const text = [
      t("play.end.shareText", { n: puzzleNo, score: won ? results.length : "X", max: MAX_GUESSES }),
      shareSquares(results),
      `${SITE_URL}/play`,
    ].join("\n");
    return (
      <>
        <NextPuzzle day={today} />
        <ShareButton text={text} />
      </>
    );
  };

  const dailyState = gameState(daily.guesses, answerId);
  const date = fmt.date(today * 86_400_000, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

  return (
    <>
      <PageHeader
        title={t("play.title")}
        meta={mode === "daily" ? t("play.meta", { n: puzzleNo, date }) : t("play.mode.practiceHint")}
        actions={<ModeSwitch mode={mode} onChange={setMode} />}
      >
        <p className="mt-3 max-w-prose text-sm text-ink-2">{t("play.intro", { max: MAX_GUESSES })}</p>
      </PageHeader>

      {mode === "daily" ? (
        <>
          <Game key={`daily-${today}`} answerId={answerId} salt={today} guesses={daily.guesses} onGuess={guessDaily} dailyFooter={dailyFooter} />
          <Stats stats={daily.stats} today={today} highlight={dailyState.won ? daily.guesses.length : null} />
        </>
      ) : (
        <Game key={`practice-${practice.id}`} answerId={practice.id} salt={practice.salt} guesses={practice.guesses} onGuess={guessPractice} onAnother={nextPractice} />
      )}
    </>
  );
}
