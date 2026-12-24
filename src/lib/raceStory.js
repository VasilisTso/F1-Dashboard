// Race story: turns Jolpica's lap and pit stop rows into what the race page shows. Pure functions.
// compactRace() is what gets cached (small, no names); buildStory() joins it with the official
// result at render time, so a later correction of the result shows up.

export const FIRST_LAP_SEASON = 1996;
export const FIRST_PIT_SEASON = 2011;

// Stops longer than this (a stopped race) keep their time but don't count towards totals.
export const LONG_STOP_MS = 10 * 60 * 1000;
const PUBLISH_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

// "1:32.064", "19:23.979" or "26.950" -> milliseconds; null when missing or malformed.
export const parseDuration = (text) => {
  if (!text || !/^(\d+:){0,2}\d+(\.\d+)?$/.test(text)) return null;
  return Math.round(text.split(":").reduce((acc, part) => acc * 60 + Number(part), 0) * 1000);
};

// { lapCount, laps: { [driverId]: { pos: [], ms: [] } }, stops: { [driverId]: [{ lap, ms }] }, provisional }
// `pos` and `ms` are indexed by lap - 1, null where a lap has no row. `provisional` means the race is
// under a week old and some of its data is still missing.
export function compactRace(lapRows, stopRows, race, now = Date.now()) {
  const laps = {};
  let lapCount = 0;
  for (const { number, timings } of lapRows) {
    lapCount = Math.max(lapCount, number);
    for (const { driverId, position, time } of timings) {
      const d = (laps[driverId] ??= { pos: [], ms: [] });
      while (d.pos.length < number) {
        d.pos.push(null);
        d.ms.push(null);
      }
      d.pos[number - 1] = Number(position) || null;
      d.ms[number - 1] = parseDuration(time);
    }
  }
  const stops = {};
  for (const { driverId, lap, duration } of stopRows) {
    (stops[driverId] ??= []).push({ lap: Number(lap), ms: parseDuration(duration) });
  }
  for (const list of Object.values(stops)) list.sort((a, b) => a.lap - b.lap);

  const recent = now - new Date(`${race.date}T00:00:00Z`).getTime() < PUBLISH_WINDOW_MS;
  const raceLaps = Number(race.results?.find((r) => r.position === "1")?.laps) || 0;
  const missing = !lapCount || lapCount < raceLaps || !stopRows.length;
  return { lapCount, laps, stops, provisional: recent && missing };
}

const DNS_STATUS = /^(did not (start|qualify|prequalify)|withdrew|107% rule)$/i;
// Laps settle it: "Withdrew" is also used for a car retired near the end (Magnussen, Turkey 2020).
const didStart = (result) =>
  Number(result.laps) > 0 || (!["W", "F"].includes(result.positionText) && !DNS_STATUS.test(result.status ?? ""));
// Numeric positionText = classified; letters are codes such as R or D.
const isClassified = (result) => /^\d+$/.test(result.positionText);

// Stopped before the flag, so their line ends early. A car that broke down late can still be classified
// (Pérez, Bahrain 2020); one that was only lapped did finish.
const FINISH_STATUS = /^(finished|lapped|\+\d+ laps?)$/i;
const didStop = (result) =>
  result.positionText === "R" || (isClassified(result) && !FINISH_STATUS.test(result.status ?? ""));

// Runs of laps between stops, [{ from, to }]. A stop on the last lap leaves no stint after it.
export function buildStints(stops, lastLap) {
  const stints = [];
  let from = 1;
  for (const end of [...stops.map((s) => s.lap), lastLap]) {
    const to = Math.min(end, lastLap);
    if (to >= from) stints.push({ from, to });
    from = Math.max(from, to + 1);
  }
  return stints;
}

// Drivers in official order, each with their grid slot, lap-by-lap positions and times, stops and stints.
//   grid: 0 = pit lane; `start` is where the line begins (pit-lane starters go to the back)
//   positions: [{ lap, pos }] from lap 0 (the start) to their last lap; empty if they didn't start
export function buildStory(data, results) {
  const started = results.filter(didStart);
  const pitLane = started.filter((r) => !Number(r.grid));
  const back = Math.max(started.length - pitLane.length, ...started.map((r) => Number(r.grid) || 0));

  const drivers = results.map((r) => {
    const id = r.Driver.driverId;
    const grid = Number(r.grid) || 0;
    const starts = didStart(r);
    const { pos, ms } = data.laps[id] ?? { pos: [], ms: [] };
    const start = !starts ? null : grid || back + 1 + pitLane.indexOf(r);
    const stops = (data.stops[id] ?? []).map((s) => ({ ...s, long: s.ms > LONG_STOP_MS }));
    return {
      id,
      name: `${r.Driver.givenName} ${r.Driver.familyName}`,
      short: r.Driver.code ?? r.Driver.familyName,
      constructorId: r.Constructor?.constructorId,
      grid,
      start,
      started: starts,
      finish: Number(r.position),
      classified: isClassified(r),
      positionText: r.positionText,
      status: r.status,
      stopped: starts && pos.length < data.lapCount && didStop(r),
      lastLap: pos.length,
      positions: starts
        ? [{ lap: 0, pos: start }, ...pos.map((p, i) => ({ lap: i + 1, pos: p })).filter((p) => p.pos)]
        : [],
      times: ms,
      stops,
      stints: buildStints(stops, pos.length),
    };
  });

  return { lapCount: data.lapCount, drivers, summary: summarise(drivers) };
}

function summarise(drivers) {
  const lapsLed = drivers
    .map((d) => ({ id: d.id, name: d.name, laps: d.positions.filter((p) => p.lap > 0 && p.pos === 1).length }))
    .filter((d) => d.laps > 0)
    .sort((a, b) => b.laps - a.laps);

  // Same rule as the result table's "places": grid slot to official position, classified drivers only.
  const climbs = drivers
    .filter((d) => d.classified && d.grid > 0 && d.grid > d.finish)
    .map((d) => ({ id: d.id, name: d.name, from: d.grid, to: d.finish, places: d.grid - d.finish }));
  const most = Math.max(0, ...climbs.map((c) => c.places));

  const all = drivers.flatMap((d) => d.stops);
  const winner = drivers.find((d) => d.classified && d.finish === 1);
  const counted = (stops) => stops.filter((s) => !s.long).length;
  return {
    lapsLed,
    climbs: climbs.filter((c) => c.places === most),
    stops: all.length
      ? {
          total: counted(all),
          long: all.length - counted(all),
          winner: winner ? { name: winner.name, count: counted(winner.stops) } : null,
        }
      : null,
  };
}

// Range of a pace axis, { min, max } in ms, fitted to normal laps: anything slower than `max` (a
// stopped race, a long stop) is drawn as off the scale. Null without times.
export function paceRange(drivers) {
  const times = drivers.flatMap((d) => d.times.filter(Boolean)).sort((a, b) => a - b);
  if (!times.length) return null;
  const median = times[Math.floor(times.length / 2)];
  return { min: times[0], max: Math.min(times.at(-1), Math.round(median * 1.25)) };
}

// 26950 -> "26.950", 92064 -> "1:32.064", 3723500 -> "1:02:03.500": the way timing screens print it.
export function formatDuration(ms) {
  const pad = (n) => String(n).padStart(2, "0");
  const hours = Math.floor(ms / 3600000);
  const minutes = Math.floor(ms / 60000) % 60;
  const seconds = Math.floor(ms / 1000) % 60;
  const rest = String(ms % 1000).padStart(3, "0");
  if (hours) return `${hours}:${pad(minutes)}:${pad(seconds)}.${rest}`;
  return minutes ? `${minutes}:${pad(seconds)}.${rest}` : `${seconds}.${rest}`;
}

// The followed driver and the one compared with them, from the URL (`?a=norris&b=piastri`).
// Unknown names, non-starters and repeats are dropped.
export const pickSelected = (drivers, ids) =>
  [...new Set(ids)].map((id) => drivers.find((d) => d.id === id && d.started)).filter(Boolean).slice(0, 2);

// Drivers shown where room is short: the top 5, the biggest climber and whoever is followed.
export function pickShown(story, selected) {
  const ids = new Set([...story.summary.climbs, ...selected].map((d) => d.id));
  return story.drivers.filter((d) => d.started && (d.finish <= 5 || ids.has(d.id)));
}

// Two drivers for the pace chart: the selected ones, topped up with the best finishers who have times.
export function pickPace(drivers, selected) {
  const others = drivers.filter((d) => d.times.some(Boolean) && !selected.includes(d));
  return [...selected, ...others].slice(0, 2);
}

// How often the driver in front at the end of a lap differs from the lap before.
export function countLeadChanges(drivers, lapCount) {
  let changes = 0;
  let leader = null;
  for (let lap = 1; lap <= lapCount; lap++) {
    const now = drivers.find((d) => d.positions.some((p) => p.lap === lap && p.pos === 1))?.id;
    if (!now) continue;
    if (leader && now !== leader) changes++;
    leader = now;
  }
  return changes;
}

// One driver's race in numbers: best and worst position (grid slot included), fastest and median lap.
// Null parts where there are no laps or times.
export function driverFacts(driver) {
  const positions = driver.lastLap
    ? driver.positions.filter((p) => p.lap > 0 || driver.grid > 0).map((p) => p.pos)
    : [];
  const times = driver.times.filter(Boolean).sort((a, b) => a - b);
  return {
    best: positions.length ? Math.min(...positions) : null,
    worst: positions.length ? Math.max(...positions) : null,
    fastest: times.length ? { ms: times[0], lap: driver.times.indexOf(times[0]) + 1 } : null,
    median: times.length ? times[Math.floor(times.length / 2)] : null,
  };
}
