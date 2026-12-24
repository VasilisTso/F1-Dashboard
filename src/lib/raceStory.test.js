import { describe, expect, it } from "vitest";
import { buildStints, buildStory, compactRace, paceRange, parseDuration } from "./raceStory";

const DAY = 24 * 60 * 60 * 1000;
const RACE_DATE = "2020-11-29";
const LATER = Date.parse("2021-06-01");

const result = (id, position, grid, extra = {}) => ({
  position: String(position),
  positionText: String(position),
  grid: String(grid),
  laps: "3",
  status: "Finished",
  Driver: { driverId: id, givenName: id.toUpperCase(), familyName: "Driver", code: id.toUpperCase() },
  Constructor: { constructorId: "team" },
  ...extra,
});
// One lap from ids in running order.
const lap = (number, ids, time = "1:30.000") => ({
  number,
  timings: ids.map((driverId, i) => ({ driverId, position: String(i + 1), time })),
});
const stop = (driverId, onLap, duration) => ({ driverId, lap: String(onLap), stop: "1", duration });
const race = (results, date = RACE_DATE) => ({ date, results });
const story = (laps, stops, results) => buildStory(compactRace(laps, stops, race(results), LATER), results);
const byId = (s, id) => s.drivers.find((d) => d.id === id);

describe("parseDuration", () => {
  it("reads seconds, minutes and hours", () => {
    expect(parseDuration("26.950")).toBe(26950);
    expect(parseDuration("1:32.064")).toBe(92064);
    expect(parseDuration("19:23.979")).toBe(1163979);
    expect(parseDuration("1:02:03.500")).toBe(3723500);
  });
  it("returns null for missing or malformed values", () => {
    for (const bad of [undefined, null, "", "abc", "1:xx", ":30"]) expect(parseDuration(bad)).toBeNull();
  });
});

describe("compactRace", () => {
  it("fills laps without a row with null", () => {
    const { laps } = compactRace([lap(1, ["a"]), lap(3, ["a"])], [], race([]), LATER);
    expect(laps.a.pos).toEqual([1, null, 1]);
    expect(laps.a.ms).toEqual([90000, null, 90000]);
  });
  it("handles empty data", () => {
    expect(compactRace([], [], race([]), LATER)).toEqual({ lapCount: 0, laps: {}, stops: {}, provisional: false });
  });
  it("is provisional only while a recent race has data missing", () => {
    const results = [result("a", 1, 1)];
    const full = [1, 2, 3].map((n) => lap(n, ["a"]));
    const pits = [stop("a", 2, "25.0")];
    const at = (laps, stops, days) =>
      compactRace(laps, stops, race(results), Date.parse(RACE_DATE) + days * DAY).provisional;
    expect(at([], [], 1)).toBe(true);
    expect(at(full.slice(0, 2), pits, 1)).toBe(true);
    expect(at(full, [], 1)).toBe(true);
    expect(at(full, pits, 1)).toBe(false);
    expect(at([], [], 8)).toBe(false);
  });
});

describe("buildStints", () => {
  it("splits at each stop", () => {
    expect(buildStints([{ lap: 10 }, { lap: 30 }], 57)).toEqual([
      { from: 1, to: 10 },
      { from: 11, to: 30 },
      { from: 31, to: 57 },
    ]);
  });
  it("copes with no stops, two stops on one lap, a stop on or past the last lap, and no laps", () => {
    expect(buildStints([], 5)).toEqual([{ from: 1, to: 5 }]);
    expect(buildStints([{ lap: 2 }, { lap: 2 }], 5)).toEqual([{ from: 1, to: 2 }, { from: 3, to: 5 }]);
    expect(buildStints([{ lap: 5 }], 5)).toEqual([{ from: 1, to: 5 }]);
    expect(buildStints([{ lap: 6 }], 5)).toEqual([{ from: 1, to: 5 }]);
    expect(buildStints([], 0)).toEqual([]);
  });
});

describe("buildStory", () => {
  it("ends a retired driver's line on their last lap and keeps the official position", () => {
    const s = story(
      [lap(1, ["a", "b"]), lap(2, ["b", "a"]), lap(3, ["a"])],
      [],
      [result("a", 1, 1), result("b", 2, 2, { positionText: "R", status: "Engine" })]
    );
    expect(byId(s, "b")).toMatchObject({ lastLap: 2, finish: 2, classified: false, status: "Engine" });
    expect(byId(s, "b").positions).toEqual([{ lap: 0, pos: 2 }, { lap: 1, pos: 2 }, { lap: 2, pos: 1 }]);
  });

  it("keeps the grid slot of a starter without laps, but gives a non-starter no line", () => {
    const s = story(
      [lap(1, ["a"])],
      [],
      [
        result("a", 1, 1),
        result("crash", 2, 5, { positionText: "R", status: "Collision", laps: "0" }),
        result("dns", 3, 2, { positionText: "W", status: "Did not start", laps: "0" }),
      ]
    );
    expect(byId(s, "crash")).toMatchObject({ started: true, lastLap: 0, positions: [{ lap: 0, pos: 5 }], stints: [] });
    expect(byId(s, "dns")).toMatchObject({ started: false, start: null, positions: [] });
  });

  it("starts pit-lane drivers (grid 0) at the back, one slot each", () => {
    const s = story(
      [lap(1, ["a", "b", "c", "d"])],
      [],
      [result("a", 1, 1), result("b", 2, 0), result("c", 3, 2), result("d", 4, 0)]
    );
    expect(s.drivers.map((d) => [d.grid, d.start])).toEqual([[1, 1], [0, 3], [2, 2], [0, 4]]);
    expect(s.summary.climbs).toEqual([]);
  });

  it("counts laps led and names every driver tied for the biggest climb", () => {
    const s = story(
      [lap(1, ["c", "a", "b"]), lap(2, ["a", "b", "c"]), lap(3, ["a", "b", "c"])],
      [],
      [result("a", 1, 3), result("b", 2, 4), result("c", 3, 1)]
    );
    expect(s.summary.lapsLed.map((d) => [d.id, d.laps])).toEqual([["a", 2], ["c", 1]]);
    expect(s.summary.climbs.map((c) => [c.id, c.places])).toEqual([["a", 2], ["b", 2]]);
    expect(s.summary.stops).toBeNull();
  });

  it("leaves stops over 10 minutes out of the totals but keeps their time", () => {
    const s = story(
      [1, 2, 3].map((n) => lap(n, ["a", "b"])),
      [stop("a", 1, "19:23.979"), stop("b", 1, "19:20.000"), stop("a", 2, "26.950"), stop("b", 2, undefined)],
      [result("a", 1, 1), result("b", 2, 2)]
    );
    expect(byId(s, "a").stops).toEqual([
      { lap: 1, ms: 1163979, long: true },
      { lap: 2, ms: 26950, long: false },
    ]);
    expect(s.summary.stops).toEqual({ total: 2, long: 2, winner: { name: "A Driver", count: 1 } });
  });

  it("handles a race without any data", () => {
    const s = story([], [], []);
    expect(s).toEqual({ lapCount: 0, drivers: [], summary: { lapsLed: [], climbs: [], stops: null } });
  });
});

describe("paceRange", () => {
  it("fits normal laps and leaves a stopped lap off the scale", () => {
    expect(paceRange([{ times: [90000, 91000, null, 92000, 1354000, 91500] }])).toEqual({ min: 90000, max: 114375 });
    expect(paceRange([{ times: [90000, 91000] }])).toEqual({ min: 90000, max: 91000 });
  });
  it("is null without times", () => expect(paceRange([{ times: [] }])).toBeNull());
});
