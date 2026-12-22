// Pulls who plays in each top flight this season from openfootball (CC0). Run by hand; the output is committed.
import { mkdirSync, writeFileSync } from "node:fs";

const FILES: Record<string, [file: string, clubs: number]> = {
  "league:eng-1": ["2026-27/en.1", 20], "league:esp-1": ["2026-27/es.1", 20], "league:ger-1": ["2026-27/de.1", 18],
  "league:ita-1": ["2026-27/it.1", 20], "league:fra-1": ["2026-27/fr.1", 18], "league:por-1": ["2026-27/pt.1", 18],
  "league:ned-1": ["2026-27/nl.1", 18], "league:bra-1": ["2026/br.1", 20],
};

const get = (url: string) => fetch(url, { signal: AbortSignal.timeout(30_000) });
const rows = [];
// One at a time: opening many connections at once made some of them time out.
for (const [league, [file, expected]] of Object.entries(FILES)) {
  const source = `https://raw.githubusercontent.com/openfootball/football.json/master/${file}.json`;
  const res = await get(source).catch(() => get(source));
  if (!res.ok) throw new Error(`${source}: ${res.status}`);
  const { matches } = (await res.json()) as { matches: { team1: string; team2: string }[] };
  const clubs = [...new Set(matches.flatMap((m) => [m.team1, m.team2]))].sort();
  if (clubs.length !== expected) throw new Error(`${league}: ${clubs.length} clubs, expected ${expected}`);
  rows.push({ league, season: file.split("/")[0], source, pulled: new Date().toISOString().slice(0, 10), clubs });
}
mkdirSync(new URL("../data/pulled/", import.meta.url), { recursive: true });
writeFileSync(new URL("../data/pulled/openfootball.json", import.meta.url), JSON.stringify(rows, null, 2) + "\n");
console.log(rows.map((r) => `${r.league} ${r.clubs.length}`).join(", "));
