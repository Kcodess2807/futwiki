// Pulls where every country and club really is (longitude, latitude) from Wikidata (CC0) into data/places.json.
// Run by hand; the output is committed so the site builds offline.
// Wikidata sometimes names a ground in the wrong town, so a ground only counts when it lies near the club's own city.
import { writeFileSync } from "node:fs";
import { loadNodes } from "./validate.ts";

type Row = Record<string, string>;
type Spot = [number, number];
async function ask(query: string): Promise<Row[]> {
  const res = await fetch("https://query.wikidata.org/sparql", { method: "POST", headers: { "User-Agent": "asset-fetch/1.0", Accept: "application/sparql-results+json", "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ query }), signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`Wikidata answered ${res.status}`);
  const { results } = (await res.json()) as { results: { bindings: Record<string, { value: string }>[] } };
  return results.bindings.map((b) => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v.value])));
}
const spot = (p: string) => p.match(/-?[\d.]+/g)!.map((v) => Math.round(Number(v) * 1000) / 1000) as Spot;
export const km = (a: Spot, b: Spot) => 111 * Math.hypot((a[0] - b[0]) * Math.cos((a[1] * Math.PI) / 180), a[1] - b[1]);

if (import.meta.main) {
  const nodes = loadNodes(), members = nodes.filter((n) => n.kind === "association"), clubs = nodes.filter((n) => n.kind === "club");
  const VALUES = `VALUES ?c { ${clubs.map((c) => `wd:${c.wikidata}`).join(" ")} }`;
  // Members whose Wikidata item goes by another name than ours, or shares its name with something else.
  const NAMED: Record<string, string> = { ENG: "Q21", SCO: "Q22", WAL: "Q25", NIR: "Q26", GUM: "Q16635", NCL: "Q33788", CAY: "Q5785", MSR: "Q13353" };
  // Two light steps for the countries: which items, then where they are. Asked at once, Wikidata gives up.
  const [own, land, byName, grounds, cities] = await Promise.all([
    ask("SELECT DISTINCT ?code ?i WHERE { ?t wdt:P3441 ?code ; wdt:P1532 ?i }"),
    ask("SELECT DISTINCT ?code ?i WHERE { ?t wdt:P3441 ?code ; wdt:P17 ?i }"),
    ask(`SELECT ?i ?p WHERE { VALUES ?i { ${Object.values(NAMED).map((q) => `wd:${q}`).join(" ")} } ?i wdt:P625 ?p }`),
    ask(`SELECT ?c ?i ?p WHERE { ${VALUES} ?c p:P115 ?s . ?s ps:P115 ?i . ?i wdt:P625 ?p . FILTER NOT EXISTS { ?s pq:P582 ?end } }`),
    ask(`SELECT ?c ?i ?p WHERE { ${VALUES} ?c wdt:P159 ?i . ?i wdt:P625 ?p }`),
  ]);
  const where = new Map((await ask(`SELECT ?i ?iLabel ?p WHERE { VALUES ?i { ${[...new Set([...own, ...land].map((r) => `wd:${r.i.split("/").pop()}`))].join(" ")} } ?i wdt:P625 ?p ; rdfs:label ?iLabel . FILTER(LANG(?iLabel) = "en") FILTER NOT EXISTS { ?i wdt:P576 ?gone } }`)).map((r) => [r.i, r]));
  const byTeam = [...own.map((r) => ({ ...r, own: "1" }) as Row), ...land.map((r) => ({ ...r, own: "0" }) as Row)].flatMap((r) => (where.has(r.i) ? [{ ...where.get(r.i), ...r } as Row] : []));
  const places: Record<string, { at: Spot; item: string; city?: true }> = {}, item = (r: Row) => r.i.split("/").pop()!;
  for (const m of members) {
    const mine = byTeam.filter((r) => r.code === m.fifaCode).sort((a, b) => +(b.iLabel === m.name) - +(a.iLabel === m.name) || +b.own - +a.own);
    const r = NAMED[m.fifaCode] ? byName.find((x) => item(x) === NAMED[m.fifaCode]) : mine[0];
    if (!r) { console.log("no place:", m.name); continue; }
    if (r.iLabel && r.iLabel !== m.name) console.log("look at:", m.name, "=", r.iLabel);
    places[m.id] = { at: spot(r.p), item: item(r) };
  }
  for (const c of clubs) {
    const of = (rows: Row[]) => rows.filter((r) => r.c.endsWith(`/${c.wikidata}`)), towns = of(cities), town = towns[0];
    const near = (r: Row) => (towns.length ? Math.min(...towns.map((t) => km(spot(t.p), spot(r.p)))) : 0), best = of(grounds).sort((a, b) => near(a) - near(b))[0];
    if (best && near(best) < 60) { places[c.id] = { at: spot(best.p), item: item(best) }; if (!town) console.log("ground not cross-checked:", c.name, places[c.id].at.join()); }
    else if (town) { places[c.id] = { at: spot(town.p), item: item(town), city: true }; console.log("placed in its city:", c.name, best ? `(ground was ${Math.round(near(best))} km away)` : ""); }
    else console.log("no place:", c.name);
  }
  const rows = Object.entries(places).map(([id, p]) => ` ${JSON.stringify(id)}: ${JSON.stringify(p)}`).join(",\n");
  writeFileSync(new URL("../data/places.json", import.meta.url), `{\n"asOf": "${new Date().toISOString().slice(0, 10)}",\n"source": "https://www.wikidata.org/wiki/",\n"places": {\n${rows}\n}\n}\n`);
  console.log(Object.keys(places).length, "places");
}
