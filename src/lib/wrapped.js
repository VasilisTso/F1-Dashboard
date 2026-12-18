import { RACE_MAX, SPRINT_MAX, buildProgression } from "./championship";

// ---- Season Wrapped ------------------------------------------------------------
// A finished season told in a few numbers: the champions, when they clinched it, and who led
// each stat. Pure: it takes the cached query data and returns plain objects for the UI.

const driverOf = (r) => ({
  id: r.Driver.driverId,
  name: `${r.Driver.givenName} ${r.Driver.familyName}`,
  familyName: r.Driver.familyName,
  constructorId: r.Constructor.constructorId,
});

// Points one entry could still score after `round`, from the weekends left on the schedule.
function maxLeftAfter(schedule, round, kind) {
  return schedule
    .filter((race) => Number(race.round) > round)
    .reduce((sum, race) => sum + RACE_MAX[kind] + (race.Sprint ? SPRINT_MAX[kind] : 0), 0);
}

// First round from which the champion could no longer be caught, judged on the cumulative
// points after each round. A rival who could only draw level still counts as alive (countback
// is not modelled), so the clinch is never reported early. The final round always settles it.
function clinchRound(rows, schedule, championId, kind) {
  let clinched = null;
  for (const row of rows) {
    const mine = row[championId] ?? 0;
    const best = Math.max(
      0,
      ...Object.entries(row)
        .filter(([id]) => id !== "round" && id !== championId)
        .map(([, points]) => points)
    );
    const left = maxLeftAfter(schedule, row.round, kind);
    const safe = left === 0 || mine - best > left;
    if (safe) clinched ??= row.round;
    else clinched = null; // caught up again later: the clinch moves on
  }
  return clinched;
}

// Entries sharing the highest non-zero value of `metric`; null when nobody scored one.
function leaders(stats, metric) {
  const top = Math.max(0, ...Object.values(stats).map((s) => s[metric]));
  if (top === 0) return null;
  return { value: top, holders: Object.values(stats).filter((s) => s[metric] === top).map((s) => s.driver) };
}

function champion(standings, kind, rows, schedule) {
  const [first, second] = standings ?? [];
  if (!first) return null;
  const id = kind === "drivers" ? first.Driver.driverId : first.Constructor.constructorId;
  const round = clinchRound(rows, schedule, id, kind);
  const race = schedule.find((r) => Number(r.round) === round);
  return {
    id,
    name: kind === "drivers" ? `${first.Driver.givenName} ${first.Driver.familyName}` : first.Constructor.name,
    constructorId: kind === "drivers" ? first.Constructors?.at(-1)?.constructorId : id,
    team: kind === "drivers" ? first.Constructors?.at(-1)?.name : null,
    points: Number(first.points),
    wins: Number(first.wins),
    margin: second ? Number(first.points) - Number(second.points) : null,
    runnerUp: second
      ? kind === "drivers"
        ? `${second.Driver.givenName} ${second.Driver.familyName}`
        : second.Constructor.name
      : null,
    clinch: round == null ? null : { round, raceName: race?.raceName ?? null, final: round === schedule.length },
  };
}

// `results` / `sprints`: { [round]: Results[] } (useSeasonResults / useSeasonSprints).
// `standings`: { drivers, constructors } standings rows. `schedule`: the season's races.
export function seasonWrapped(results = {}, sprints = {}, standings = {}, schedule = []) {
  const drivers = buildProgression(results, sprints, "drivers");
  const teams = buildProgression(results, sprints, "constructors");

  const stats = {};
  const winners = new Set();
  let climb = null;
  const rounds = Object.keys(results).map(Number).sort((a, b) => a - b);
  for (const round of rounds) {
    for (const r of results[round]) {
      const driver = driverOf(r);
      const s = (stats[driver.id] ??= { driver, wins: 0, podiums: 0, poles: 0, fastestLaps: 0, dnfs: 0, pointsFinishes: 0 });
      s.driver = driver; // latest team wins for a driver who switched
      const pos = Number(r.position);
      const grid = Number(r.grid);
      const classified = /^\d+$/.test(r.positionText);
      if (pos === 1) {
        s.wins += 1;
        winners.add(driver.id);
      }
      if (classified && pos <= 3) s.podiums += 1;
      if (grid === 1) s.poles += 1;
      if (r.FastestLap?.rank === "1") s.fastestLaps += 1;
      if (r.positionText === "R") s.dnfs += 1;
      if (Number(r.points) > 0) s.pointsFinishes += 1;
      // Pit-lane starts (grid 0) would read as a climb from last place; skip them.
      if (classified && grid > 0) {
        const gain = grid - pos;
        if (gain > 0 && (!climb || gain > climb.gain || (gain === climb.gain && pos < climb.position))) {
          const race = schedule.find((x) => Number(x.round) === round);
          climb = { driver, gain, grid, position: pos, round, raceName: race?.raceName ?? null };
        }
      }
    }
  }

  return {
    driverChampion: champion(standings.drivers, "drivers", drivers.rows, schedule),
    constructorChampion: champion(standings.constructors, "constructors", teams.rows, schedule),
    mostWins: leaders(stats, "wins"),
    mostPodiums: leaders(stats, "podiums"),
    mostPoles: leaders(stats, "poles"),
    mostFastestLaps: leaders(stats, "fastestLaps"),
    mostDnfs: leaders(stats, "dnfs"),
    mostPointsFinishes: leaders(stats, "pointsFinishes"),
    biggestClimb: climb,
    distinctWinners: winners.size,
    races: rounds.length,
  };
}

// The running season is over: no next race, and the last classified round is the final one.
export function isOffSeason({ isCurrent, nextRace, lastRound, scheduleLength }) {
  return (
    !!isCurrent && nextRace === null && !!scheduleLength && Number(lastRound) === Number(scheduleLength)
  );
}
