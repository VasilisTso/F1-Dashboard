// Writes src/data/circuitMeta.json: location and history for every circuit that has a bundled
// layout in src/data/circuits/ (the "Guess the Circuit" game needs both). Run by hand when the
// layouts or the calendar change:
//
//   node scripts/build-circuit-meta.mjs
//
// The output is committed, so neither builds nor users ever make these requests.

import { readdir, writeFile } from "node:fs/promises";

const API = "https://api.jolpi.ca/ergast/f1";
const LAYOUTS = new URL("../src/data/circuits/", import.meta.url);
const OUT = new URL("../src/data/circuitMeta.json", import.meta.url);
const GAP_MS = 500; // Jolpica allows ~4 req/s burst and 500 req/h; stay well under the burst

let last = 0;
async function get(path, tries = 0) {
  const wait = Math.max(0, last + GAP_MS - Date.now());
  if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
  last = Date.now();
  // Jolpica refuses the default Node user agent.
  const res = await fetch(`${API}${path}`, { headers: { "User-Agent": "f1-dashboard-build-script" } });
  // Rate limited: wait as asked (or 10s) and try again, up to 5 times.
  if (res.status === 429 && tries < 5) {
    const seconds = Number(res.headers.get("retry-after")) || 10;
    console.warn(`429, retrying ${path} in ${seconds}s`);
    await new Promise((resolve) => setTimeout(resolve, seconds * 1000));
    return get(path, tries + 1);
  }
  if (!res.ok) throw new Error(`${res.status} ${path}`);
  return (await res.json()).MRData;
}

const ids = (await readdir(LAYOUTS)).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5)).sort();

// Every circuit, one page at a time.
const circuits = new Map();
for (let offset = 0; ; offset += 100) {
  const data = await get(`/circuits.json?limit=100&offset=${offset}`);
  for (const c of data.CircuitTable.Circuits) circuits.set(c.circuitId, c);
  if (offset + 100 >= Number(data.total)) break;
}

const meta = {};
for (const id of ids) {
  const circuit = circuits.get(id);
  if (!circuit) {
    console.warn(`skipped ${id}: not a Jolpica circuit`);
    continue;
  }
  // Races come oldest first: the first one gives the debut, `total` finds the latest.
  const first = await get(`/circuits/${id}/races.json?limit=1`);
  const total = Number(first.total);
  const latest = total > 1 ? (await get(`/circuits/${id}/races.json?limit=1&offset=${total - 1}`)).RaceTable.Races[0] : first.RaceTable.Races[0];
  const { locality, country, lat, long } = circuit.Location;
  meta[id] = {
    name: circuit.circuitName,
    locality,
    country,
    lat: Number(lat),
    long: Number(long),
    firstYear: Number(first.RaceTable.Races[0]?.season) || null,
    races: total,
    latest: latest ? { season: latest.season, round: latest.round } : null,
  };
  console.log(`${id}: ${locality}, ${country}, ${meta[id].firstYear}–${latest?.season} (${total})`);
}

await writeFile(OUT, `${JSON.stringify(meta, null, 1)}\n`);
console.log(`${Object.keys(meta).length} of ${ids.length} circuits written`);
