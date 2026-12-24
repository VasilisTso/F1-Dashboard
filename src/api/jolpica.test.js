import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const http = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("axios", () => ({ default: { create: () => http } }));
import { getRaceLaps, getRacePitStops } from "./jolpica";

// 250 rows, 20 a lap after a first lap of 10, so both page edges fall in the middle of a lap.
const rows = Array.from({ length: 250 }, (_, i) => ({
  lap: Math.floor((i + 10) / 20) + 1,
  timing: { driverId: `d${i}`, position: "1", time: "1:30.000" },
}));
const lapPage = ({ limit, offset }) => {
  const laps = new Map();
  for (const { lap, timing } of rows.slice(offset, offset + limit)) laps.set(lap, [...(laps.get(lap) ?? []), timing]);
  const Laps = [...laps].map(([number, Timings]) => ({ number: String(number), Timings }));
  return { data: { MRData: { total: String(rows.length), RaceTable: { Races: Laps.length ? [{ Laps }] : [] } } } };
};
const fail = (status, headers = {}) => Object.assign(new Error(`HTTP ${status}`), { response: { status, headers } });
const offsets = () => http.get.mock.calls.map(([, { params }]) => params.offset);
// Runs the timers of the throttle and backoff; settles to { value } or { error }.
const settle = async (promise) => {
  const outcome = promise.then((value) => ({ value }), (error) => ({ error }));
  await vi.runAllTimersAsync();
  return outcome;
};

// The throttle remembers its last slot between tests, so each test starts an hour after the previous one.
let clock = Date.now();
beforeEach(() => {
  clock += 60 * 60 * 1000;
  vi.useFakeTimers({ now: clock });
});
afterEach(() => {
  vi.useRealTimers();
  http.get.mockReset();
});

describe("getRaceLaps", () => {
  it("merges laps split across pages and reports every page", async () => {
    http.get.mockImplementation(async (_, { params }) => lapPage(params));
    const onPage = vi.fn();
    const { value } = await settle(getRaceLaps(2020, 15, { onPage }));
    expect(offsets()).toEqual([0, 100, 200]);
    expect(onPage.mock.calls).toEqual([[250], [250], [250]]);
    expect(value.map((l) => l.number)).toEqual(Array.from({ length: 13 }, (_, i) => i + 1));
    expect(value.find((l) => l.number === 6).timings).toHaveLength(20); // rows 90-109
    expect(value.flatMap((l) => l.timings)).toHaveLength(250);
  });

  it("keeps the other pages when one fails, so a retry fetches only that one", async () => {
    http.get.mockImplementation(async (_, { params }) => {
      if (params.offset === 100) throw fail(500);
      return lapPage(params);
    });
    const pages = {};
    const { error } = await settle(getRaceLaps(2020, 15, { pages }));
    expect(error.message).toBe("HTTP 500");
    expect(Object.keys(pages)).toEqual(["0", "200"]);

    http.get.mockReset();
    http.get.mockImplementation(async (_, { params }) => lapPage(params));
    const { value } = await settle(getRaceLaps(2020, 15, { pages }));
    expect(offsets()).toEqual([100]);
    expect(value.flatMap((l) => l.timings)).toHaveLength(250);
    expect(value.map((l) => l.number)).toEqual(Array.from({ length: 13 }, (_, i) => i + 1));
  });

  it("waits as long as Retry-After asks", async () => {
    http.get.mockRejectedValueOnce(fail(429, { "retry-after": "6" })).mockImplementation(async (_, { params }) => lapPage(params));
    const done = getRaceLaps(2020, 15);
    await vi.advanceTimersByTimeAsync(5900);
    expect(http.get).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1000);
    expect(http.get.mock.calls.length).toBeGreaterThan(1);
    expect((await settle(done)).error).toBeUndefined();
  });

  it("gives up at once when Retry-After is over a minute", async () => {
    http.get.mockRejectedValue(fail(429, { "retry-after": "1800" }));
    expect((await settle(getRaceLaps(2020, 15))).error.message).toBe("HTTP 429");
    expect(http.get).toHaveBeenCalledTimes(1);
  });

  it("stops when aborted", async () => {
    const controller = new AbortController();
    http.get.mockImplementation(async (_, { params }) => {
      controller.abort();
      return lapPage(params);
    });
    const { error } = await settle(getRaceLaps(2020, 15, { signal: controller.signal }));
    expect(error.name).toBe("AbortError");
    expect(http.get).toHaveBeenCalledTimes(1);
  });

  it("returns nothing for a race without laps", async () => {
    http.get.mockResolvedValue({ data: { MRData: { total: "0", RaceTable: { Races: [] } } } });
    expect((await settle(getRaceLaps(1995, 1))).value).toEqual([]);
    expect(http.get).toHaveBeenCalledTimes(1);
  });
});

describe("getRacePitStops", () => {
  it("returns the rows, or an empty list", async () => {
    const PitStops = [{ driverId: "a", lap: "1", stop: "1", duration: "26.950" }];
    http.get.mockResolvedValueOnce({ data: { MRData: { total: "1", RaceTable: { Races: [{ PitStops }] } } } });
    expect((await settle(getRacePitStops(2020, 15))).value).toEqual(PitStops);
    http.get.mockResolvedValueOnce({ data: { MRData: { total: "0", RaceTable: { Races: [] } } } });
    expect((await settle(getRacePitStops(2005, 1))).value).toEqual([]);
  });
});
