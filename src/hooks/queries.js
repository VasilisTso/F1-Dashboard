import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import * as api from "../api/jolpica";
import { useSeason } from "../context/SeasonContext";
import { useI18n } from "../i18n/LanguageContext";
import { circuitLayout } from "../lib/circuits";
import { compactRace, FIRST_PIT_SEASON } from "../lib/raceStory";

const HOUR = 60 * 60 * 1000;
export const WEEK = 7 * 24 * HOUR;

// `meta.persist` marks queries main.jsx saves to IndexedDB, so they survive reloads and
// new visits (see PERSIST_MAX_AGE there; gcTime must be at least that long).
const PERSIST = { persist: true };

// Live season data changes after each session, so it refetches when the tab regains focus
// (only once stale, so at most every 5 minutes). Not persisted: an old copy would pass for live.
const LIVE = { staleTime: 5 * 60 * 1000, refetchOnWindowFocus: true };
// Finished seasons, profiles and wiki text: effectively fixed, kept for a week across visits.
const HISTORY = { staleTime: WEEK, gcTime: WEEK, meta: PERSIST };
// All-time totals move at most once per race. Persisted so a profile paints instantly, then
// refreshed in the background once an hour old.
const CAREER = { staleTime: HOUR, gcTime: WEEK, meta: PERSIST };
const staleFor = (season) => (season === "current" ? LIVE : HISTORY);

export const useSeasons = () =>
  useQuery({ queryKey: ["seasons"], queryFn: api.getSeasons, ...HISTORY });

export const useDriverStandings = () => {
  const { season } = useSeason();
  return useQuery({
    queryKey: ["driverStandings", season],
    queryFn: () => api.getDriverStandings(season),
    ...staleFor(season),
  });
};

export const useConstructorStandings = () => {
  const { season } = useSeason();
  return useQuery({
    queryKey: ["constructorStandings", season],
    queryFn: () => api.getConstructorStandings(season),
    ...staleFor(season),
  });
};

// `override` (a year, e.g. from a race URL) beats the season selector. This year maps to
// "current" so it shares the cache entry with the rest of the app.
export const useSchedule = (override, { enabled = true } = {}) => {
  const ctx = useSeason();
  const season =
    override == null ? ctx.season : Number(override) === new Date().getFullYear() ? "current" : String(override);
  return useQuery({
    queryKey: ["schedule", season],
    queryFn: () => api.getSchedule(season),
    enabled,
    ...staleFor(season),
  });
};

export const useSeasonResults = () => {
  const { season } = useSeason();
  return useQuery({
    queryKey: ["seasonResults", season],
    queryFn: () => api.getSeasonResults(season),
    ...staleFor(season),
  });
};

export const useSeasonSprints = () => {
  const { season } = useSeason();
  return useQuery({
    queryKey: ["seasonSprints", season],
    queryFn: () => api.getSeasonSprints(season),
    ...staleFor(season),
  });
};

// "Next race" only exists for the running season.
export const useNextRace = () => {
  const { isCurrent } = useSeason();
  return useQuery({
    queryKey: ["nextRace"],
    queryFn: api.getNextRace,
    enabled: isCurrent,
    ...LIVE,
    // Keeps an open Overview moving on to the following round once a race is classified.
    refetchInterval: 10 * 60 * 1000,
  });
};

export const useLastRaceResults = () => {
  const { season } = useSeason();
  return useQuery({
    queryKey: ["lastRaceResults", season],
    queryFn: () => api.getLastRaceResults(season),
    ...staleFor(season),
  });
};

export const useDrivers = () => {
  const { season } = useSeason();
  return useQuery({
    queryKey: ["drivers", season],
    queryFn: () => api.getDrivers(season),
    ...staleFor(season),
  });
};

export const useDriver = (driverId) =>
  useQuery({
    queryKey: ["driver", driverId],
    queryFn: () => api.getDriver(driverId),
    enabled: !!driverId,
    ...HISTORY,
  });

export const useDriverCareer = (driverId) =>
  useQuery({
    queryKey: ["driverCareer", driverId],
    queryFn: () => api.getDriverCareer(driverId),
    enabled: !!driverId,
    ...CAREER,
    // A driver whose last season is over won't add to the totals: no hourly refresh.
    staleTime: (q) => (Number(q.state.data?.lastSeason) < new Date().getFullYear() ? WEEK : HOUR),
  });

export const useDriverConstructors = (driverId) =>
  useQuery({
    queryKey: ["driverConstructors", driverId],
    queryFn: () => api.getDriverConstructors(driverId),
    enabled: !!driverId,
    ...CAREER,
  });

export const useDriverSeasonResults = (driverId) => {
  const { season } = useSeason();
  return useQuery({
    queryKey: ["driverSeasonResults", driverId, season],
    queryFn: () => api.getDriverSeasonResults(driverId, season),
    enabled: !!driverId,
    ...staleFor(season),
  });
};

export const useDriverSeasonSprints = (driverId) => {
  const { season } = useSeason();
  return useQuery({
    queryKey: ["driverSeasonSprints", driverId, season],
    queryFn: () => api.getDriverSeasonSprints(driverId, season),
    enabled: !!driverId,
    ...staleFor(season),
  });
};

// Season and round come from the race URL, not the season selector.
export const useRace = (season, round) =>
  useQuery({
    queryKey: ["race", season, round],
    queryFn: () => api.getRace(season, round),
    enabled: !!season && !!round,
    ...(Number(season) < new Date().getFullYear() ? HISTORY : LIVE),
  });

// Pages of race stories still being loaded, so a retry (or coming back to the race) fetches only
// the missing ones. Dropped once the story is complete; only its compact form is cached.
const storyPages = new Map();
const RECHECK = 5 * 60 * 1000;

// Lap-by-lap data of a finished race (`race` from useRace): about a dozen requests, so nothing is
// fetched until `enabled`. A cached story is returned either way. `progress` is { loaded, total }
// in requests, null until the first one lands.
export function useRaceStory(race, { enabled = false } = {}) {
  const { season, round } = race;
  const [progress, setProgress] = useState(null);
  const query = useQuery({
    queryKey: ["raceStory", season, round],
    queryFn: async ({ signal }) => {
      const key = `${season}/${round}`;
      if (!storyPages.has(key)) storyPages.set(key, { laps: {}, stops: {} });
      const pages = storyPages.get(key);
      const hasPits = Number(season) >= FIRST_PIT_SEASON;
      let lapPages = 0;
      const report = () =>
        setProgress({
          loaded: Object.keys(pages.laps).length + Object.keys(pages.stops).length,
          total: lapPages + (hasPits ? Math.max(1, Object.keys(pages.stops).length) : 0),
        });
      const laps = await api.getRaceLaps(season, round, {
        pages: pages.laps,
        signal,
        onPage: (rows) => {
          lapPages = Math.max(1, Math.ceil(rows / 100));
          report();
        },
      });
      // No laps means no stops either: don't ask.
      const stops =
        hasPits && laps.length
          ? await api.getRacePitStops(season, round, { pages: pages.stops, signal, onPage: report })
          : [];
      storyPages.delete(key);
      return compactRace(laps, stops, race);
    },
    enabled,
    retry: false, // per-request retries happen inside
    ...HISTORY,
    // Laps can arrive later than the result: until they're all in, the answer is short-lived
    // (and never saved, see main.jsx).
    staleTime: (q) => (q.state.data?.provisional ? RECHECK : WEEK),
    refetchInterval: (q) => (q.state.data?.provisional && !q.state.data.lapCount ? RECHECK : false),
  });
  return { ...query, progress };
}

export const useConstructor = (constructorId) =>
  useQuery({
    queryKey: ["constructor", constructorId],
    queryFn: () => api.getConstructor(constructorId),
    enabled: !!constructorId,
    ...HISTORY,
  });

export const useConstructorCareer = (constructorId) =>
  useQuery({
    queryKey: ["constructorCareer", constructorId],
    queryFn: () => api.getConstructorCareer(constructorId),
    enabled: !!constructorId,
    ...CAREER,
  });

export const useConstructorSeasons = (constructorId) =>
  useQuery({
    queryKey: ["constructorSeasons", constructorId],
    queryFn: () => api.getConstructorSeasons(constructorId),
    enabled: !!constructorId,
    ...CAREER,
  });

// Seasons fetched before the user asks for the full history.
export const RECENT_SEASONS = 15;

// Points per season (one throttled request each, no cross-season endpoint). Recent seasons load
// first; older ones once `full` is true (or immediately when they're all cached). Rows stream in via `partial` so the chart fills
// progressively. Mount once per constructor (key by id) so streamed rows never mix teams.
export function useConstructorHistory(constructorId, seasons, { full = false } = {}) {
  const [partial, setPartial] = useState({});
  const addRow = useCallback((row) => setPartial((prev) => ({ ...prev, [row.season]: row })), []);
  // Retries resume from the streamed rows instead of refetching every season.
  const known = useRef(partial);
  useEffect(() => {
    known.current = partial;
  }, [partial]);

  const recent = seasons?.slice(-RECENT_SEASONS) ?? [];
  const older = useMemo(() => seasons?.slice(0, -RECENT_SEASONS) ?? [], [seasons]);
  // Older seasons already in storage are free, so show them without asking.
  const olderCached = useMemo(
    () => older.length > 0 && api.areSeasonsCached(constructorId, older),
    [constructorId, older]
  );
  const loadOlder = full || olderCached;

  const recentQ = useQuery({
    // The season list is part of the key: a newly listed season must refetch, not hit the cache.
    queryKey: ["constructorHistory", constructorId, "recent", recent.join(",")],
    queryFn: () => api.getConstructorSeasonPoints(constructorId, recent, addRow, known.current),
    enabled: !!constructorId && recent.length > 0,
    retry: false, // per-request retries happen inside
    ...CAREER,
  });
  const olderQ = useQuery({
    queryKey: ["constructorHistory", constructorId, "older", older.length],
    queryFn: () => api.getConstructorSeasonPoints(constructorId, older, addRow, known.current),
    enabled: !!constructorId && loadOlder && older.length > 0,
    retry: false,
    ...HISTORY,
  });

  const bySeason = { ...partial };
  for (const row of [...(recentQ.data ?? []), ...(olderQ.data ?? [])]) bySeason[row.season] = row;
  const rows = Object.values(bySeason).sort((a, b) => a.season - b.season);

  return {
    rows,
    olderCount: older.length,
    hasFull: older.length === 0 || olderQ.isSuccess,
    loadingOlder: loadOlder,
    isLoading: recentQ.isFetching || olderQ.isFetching,
    error: recentQ.error ?? olderQ.error,
    retry: () => (recentQ.error ? recentQ.refetch() : olderQ.refetch()),
  };
}

export const useWikiSummary = (wikiUrl) => {
  const { lang } = useI18n();
  return useQuery({
    queryKey: ["wiki", wikiUrl, lang],
    queryFn: () => api.getWikiSummary(wikiUrl, lang),
    enabled: !!wikiUrl,
    // Keep the same article's previous-language text on screen while the other loads.
    placeholderData: (prev, prevQuery) => (prevQuery?.queryKey[1] === wikiUrl ? prev : undefined),
    ...HISTORY,
  });
};

// A circuit's bundled layout file (outline, start line, length); undefined until it loads, and
// always for circuits without one. Shared cache key, so the map, the game and its teaser load it once.
export const useCircuitLayout = (circuitId) => {
  const load = circuitLayout(circuitId);
  return useQuery({
    queryKey: ["circuitLayout", circuitId],
    queryFn: load,
    enabled: !!load,
    staleTime: Infinity,
    gcTime: Infinity,
  });
};
