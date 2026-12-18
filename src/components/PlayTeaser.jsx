import { useMemo } from "react";
import { Link } from "react-router-dom";
import { LuArrowRight, LuFlame } from "react-icons/lu";
import { useCircuitLayout } from "../hooks/queries";
import { useNow } from "../hooks/useNow";
import { useI18n } from "../i18n/LanguageContext";
import {
  CIRCUITS,
  MAX_GUESSES,
  currentStreak,
  dailyCircuit,
  dayNumber,
  gameState,
  loadSave,
  puzzleNumber,
  revealFraction,
  revealStart,
} from "../lib/play";
import { Card } from "./ui";

const playButton =
  "inline-flex h-10 items-center justify-center gap-2 rounded-panel bg-accent px-4 text-sm font-semibold text-on-accent transition-[filter] duration-150 hover:brightness-110";

// Today's outline as far as the player has drawn it: the same seeded dash as on /play, so the
// teaser never shows more of the track than the game has. Decorative; the text carries the state.
function Silhouette({ id, salt, fraction }) {
  const { data } = useCircuitLayout(id);
  const shown = fraction * 100;
  const { offset, reverse } = revealStart(id, salt);
  const from = reverse ? offset * 100 - shown : offset * 100;
  return (
    <div className="size-24 shrink-0 rounded-panel border border-line bg-surface-1/40 p-2.5 text-ink sm:size-28" aria-hidden>
      {data && (
        <svg viewBox={data.viewBox} className="size-full">
          <path
            d={data.d}
            pathLength={100}
            fill="none"
            stroke="currentColor"
            // In viewBox units, as on /play: a non-scaling stroke breaks pathLength dashes.
            strokeWidth={28}
            strokeLinejoin="round"
            strokeLinecap="round"
            strokeDasharray={`${shown} ${100 - shown}`}
            strokeDashoffset={100 - from}
          />
        </svg>
      )}
    </div>
  );
}

// Overview card for the daily "Guess the circuit" puzzle: today's outline, where the player is
// with it, and their streak. Reads the same save as /play; shown only in the off-season.
export function PlayTeaser() {
  const { t } = useI18n();
  // Rolls over to the next puzzle at UTC midnight while the page is open.
  const today = dayNumber(useNow(60_000));
  // The save only changes on /play, so reading it once per day (and per visit) is enough.
  const save = useMemo(() => loadSave(), [today]); // eslint-disable-line react-hooks/exhaustive-deps
  const answerId = dailyCircuit(today);
  const guesses = save.day === today ? save.guesses : [];
  const { won, done } = gameState(guesses, answerId);
  const streak = currentStreak(save.stats, today);

  const status = done
    ? won
      ? t("play.end.won", { count: guesses.length, n: guesses.length })
      : t("play.end.lost")
    : guesses.length
      ? t("play.teaser.inProgress", { n: guesses.length, max: MAX_GUESSES })
      : t("play.teaser.fresh");

  return (
    // Container query, not a viewport one: the card is narrowest (about 350px) at 1024, beside Wrapped.
    // From 34rem (room for the longest Greek label) the button joins the text row; narrower, it drops below.
    <Card title={t("play.title")} className="@container">
      <div className="flex flex-col gap-4 @[34rem]:flex-row @[34rem]:items-center">
        <div className="flex min-w-0 flex-1 items-start gap-4">
          <Silhouette id={answerId} salt={today} fraction={revealFraction(guesses.length, done)} />
          <div className="min-w-0 flex-1">
            <p className="label-caps">{t("play.teaser.number", { n: puzzleNumber(today) })}</p>
            <p className={`mt-1 font-display text-2xl uppercase text-balance ${done && won ? "text-gain" : "text-ink"}`}>
              {status}
            </p>
            {done && <p className="mt-0.5 truncate text-sm text-ink-2">{CIRCUITS[answerId].name}</p>}
            <p className="mt-1 flex items-center gap-1.5 text-sm text-ink-2">
              <LuFlame className={`size-4 ${streak ? "text-accent-ink" : "text-ink-3"}`} aria-hidden />
              {streak ? t("play.teaser.streak", { count: streak, n: streak }) : t("play.teaser.noStreak")}
            </p>
          </div>
        </div>
        <Link to="/play" className={`${playButton} w-full shrink-0 @[34rem]:w-auto`}>
          {t(done ? "play.teaser.see" : guesses.length ? "play.teaser.continue" : "play.teaser.play")}
          <LuArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
    </Card>
  );
}
