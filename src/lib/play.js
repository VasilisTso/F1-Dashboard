// "Guess the Circuit": pure game logic. Circuit data comes from src/data/circuitMeta.json
// (scripts/build-circuit-meta.mjs); every circuit in it also has a bundled layout.
import META from "../data/circuitMeta.json";

export const CIRCUITS = META;
export const CIRCUIT_IDS = Object.keys(META).sort();
export const MAX_GUESSES = 5;
// Wrong guesses after which each hint unlocks. The hints describe the track, not where it is: the
// distance feedback already locates it, and a country could be typed straight into the search.
export const HINT_AFTER = { era: 2, length: 3, start: 4 };

export const decadeOf = (year) => Math.floor(year / 10) * 10;

// Racing direction from a layout path. The path runs in the racing direction, and in SVG
// coordinates (y down) a positive shoelace area means clockwise on screen.
export function isClockwise(d) {
  const pts = [...d.matchAll(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g)].map((m) => [Number(m[1]), Number(m[2])]);
  let area = 0;
  pts.forEach(([x1, y1], i) => {
    const [x2, y2] = pts[(i + 1) % pts.length];
    area += x1 * y2 - x2 * y1;
  });
  return area > 0;
}

const DAY_MS = 86_400_000;
// UTC day the daily puzzle started; puzzle #1 was played on it.
const LAUNCH_DAY = Date.UTC(2026, 11, 18) / DAY_MS;

// UTC day number: everyone, in every time zone, shares the same puzzle.
export const dayNumber = (ms = Date.now()) => Math.floor(ms / DAY_MS);
export const puzzleNumber = (day) => day - LAUNCH_DAY + 1;
// Start of the next UTC day, when the next puzzle unlocks.
export const nextPuzzleAt = (day) => (day + 1) * DAY_MS;

// mulberry32: small, fast, good enough for a shuffle.
function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const shuffle = (list, seed) => {
  const rand = random(seed);
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

// One shuffled pass over every circuit per cycle, so none repeats until all have been played.
// A new cycle never opens with the circuit that closed the previous one.
const cycles = new Map();
function cycleOrder(cycle) {
  if (!cycles.has(cycle)) {
    const order = shuffle(CIRCUIT_IDS, 0x0f1da5 + cycle * 7919);
    if (cycle > 0 && order[0] === cycleOrder(cycle - 1).at(-1)) [order[0], order[1]] = [order[1], order[0]];
    cycles.set(cycle, order);
  }
  return cycles.get(cycle);
}

export function dailyCircuit(day) {
  const n = Math.max(0, day - LAUNCH_DAY);
  return cycleOrder(Math.floor(n / CIRCUIT_IDS.length))[n % CIRCUIT_IDS.length];
}

// Any circuit but `except`, for practice.
export const randomCircuit = (except) => {
  const pool = CIRCUIT_IDS.filter((id) => id !== except);
  return pool[Math.floor(Math.random() * pool.length)];
};

// Where the outline starts drawing, and which way it grows. Seeded by the circuit and a salt (the
// day for the daily puzzle, a random number for practice), so a circuit that comes round again in
// a later cycle starts from a different piece of track, maybe running the other way. Same salt,
// same reveal: everyone sees the same outline on a given day, and a reload doesn't change it.
// The start stays between 15% and 85% of the lap, away from the start/finish line.
const hash = (s) => [...s].reduce((h, c) => Math.imul(h, 31) + c.charCodeAt(0), 7);
export function revealStart(id, salt) {
  const rand = random(hash(id) ^ Math.imul(salt, 2654435761));
  return { offset: 0.15 + rand() * 0.7, reverse: rand() < 0.5 };
}

// Share of the outline shown after `guesses` guesses; the whole of it once the game is over.
const REVEAL = [0.2, 0.35, 0.5, 0.65, 0.8];
export const revealFraction = (guesses, done) => (done ? 1 : REVEAL[Math.min(guesses, REVEAL.length - 1)]);

const rad = (deg) => (deg * Math.PI) / 180;

// Great-circle distance in km and initial bearing in degrees (0 = north, clockwise) from a to b.
export function distanceAndBearing(a, b) {
  const [φ1, φ2] = [rad(a.lat), rad(b.lat)];
  const Δφ = φ2 - φ1;
  const Δλ = rad(b.long - a.long);
  const h = Math.sin(Δφ / 2) ** 2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) ** 2;
  const km = 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
  const y = Math.sin(Δλ) * Math.cos(φ2);
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
  const bearing = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  return { km: Math.round(km), bearing: Math.round(bearing) };
}

const COMPASS = ["n", "ne", "e", "se", "s", "sw", "w", "nw"];
export const compass = (bearing) => COMPASS[Math.round(bearing / 45) % 8];

// Feedback for one guess against the answer.
export function judge(guessId, answerId) {
  if (guessId === answerId) return { id: guessId, correct: true, km: 0, bearing: 0 };
  return { id: guessId, correct: false, ...distanceAndBearing(CIRCUITS[guessId], CIRCUITS[answerId]) };
}

export function gameState(guesses, answerId) {
  const results = guesses.map((id) => judge(id, answerId));
  const won = results.some((r) => r.correct);
  const done = won || guesses.length >= MAX_GUESSES;
  const wrong = results.filter((r) => !r.correct).length;
  return { results, won, done, wrong };
}

// Search: accent- and case-insensitive, across circuit, city and (localised) country names.
const fold = (s) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
export function searchCircuits(query, { exclude = [], country = (c) => c, limit = 8 } = {}) {
  const q = fold(query.trim());
  if (!q) return [];
  const wordStart = (f) => f.startsWith(q) || f.includes(` ${q}`);
  // Ranked: a circuit or city word starting with the query, then a country, then anything containing it.
  const tiers = [[], [], []];
  for (const id of CIRCUIT_IDS) {
    if (exclude.includes(id)) continue;
    const c = CIRCUITS[id];
    const place = [c.name, c.locality].map(fold);
    const nation = [c.country, country(c.country)].map(fold);
    if (place.some(wordStart)) tiers[0].push(id);
    else if (nation.some(wordStart)) tiers[1].push(id);
    else if ([...place, ...nation].some((f) => f.includes(q))) tiers[2].push(id);
  }
  return tiers.flat().slice(0, limit);
}

// ---- Storage ---------------------------------------------------------------

const KEY = "f1dash:play:v1";
const EMPTY_STATS = { played: 0, wins: 0, streak: 0, best: 0, lastWin: null, dist: Array(MAX_GUESSES).fill(0) };

export function loadSave() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY));
    if (raw && typeof raw === "object") {
      return {
        day: Number.isInteger(raw.day) ? raw.day : null,
        guesses: Array.isArray(raw.guesses) ? raw.guesses.filter((id) => CIRCUITS[id]).slice(0, MAX_GUESSES) : [],
        done: !!raw.done,
        stats: { ...EMPTY_STATS, ...raw.stats },
      };
    }
  } catch {
    // unreadable or blocked storage: start fresh
  }
  return { day: null, guesses: [], done: false, stats: EMPTY_STATS };
}

export function writeSave(save) {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    // storage blocked (private mode): progress lasts for this visit only
  }
}

// Stats after finishing `day`'s puzzle.
export function recordResult(stats, day, won, guessCount) {
  const next = { ...stats, dist: [...stats.dist], played: stats.played + 1 };
  if (won) {
    next.wins += 1;
    next.streak = stats.lastWin === day - 1 ? stats.streak + 1 : 1;
    next.best = Math.max(next.best, next.streak);
    next.lastWin = day;
    next.dist[guessCount - 1] += 1;
  } else {
    next.streak = 0;
  }
  return next;
}

// The streak still counts if the last win was today or yesterday.
export const currentStreak = (stats, today) => (stats.lastWin != null && stats.lastWin >= today - 1 ? stats.streak : 0);

// Emoji row for sharing: green for the answer, then warmer the closer a miss was.
export const shareSquares = (results) =>
  results.map((r) => (r.correct ? "🟩" : r.km < 1000 ? "🟨" : r.km < 3000 ? "🟧" : "🟥")).join("");
