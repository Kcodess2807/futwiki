// Pulls founding year, city, stadium and colours for every club in data/club-ids.json from Wikidata (CC0).
// Run by hand; the output is committed so the site builds offline.
import { readFileSync, writeFileSync } from "node:fs";

const ids = JSON.parse(readFileSync(new URL("../data/club-ids.json", import.meta.url), "utf8")) as { wikidata: string }[];
const VALUES = `VALUES ?c { ${ids.map((i) => `wd:${i.wikidata}`).join(" ")} }`;
const LABEL = `SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul,es,pt,fr,de,it,nl". }`;

type Row = Record<string, string | undefined>;
async function ask(query: string): Promise<Row[]> {
  const url = "https://query.wikidata.org/sparql?" + new URLSearchParams({ query, format: "json" });
  const get = () => fetch(url, { headers: { "User-Agent": "football-atlas-build/0.1" }, signal: AbortSignal.timeout(60_000) });
  const res = await get().catch(get);
  if (!res.ok) throw new Error(`Wikidata answered ${res.status}, retry after ${res.headers.get("retry-after") ?? "a while"}`);
  const { results } = (await res.json()) as { results: { bindings: Record<string, { value: string }>[] } };
  return results.bindings.map((b) => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v.value])));
}

// Best-ranked values only. A stadium counts if its use has not ended.
const founded = await ask(`SELECT ?c ?v WHERE { ${VALUES} ?c wdt:P571 ?v }`);
const cities = await ask(`SELECT ?c ?vLabel WHERE { ${VALUES} ?c wdt:P159 ?v . ${LABEL} }`);
const colours = await ask(`SELECT DISTINCT ?c ?v WHERE { ${VALUES} ?c wdt:P6364/wdt:P465 ?v }`);
const venues = await ask(`SELECT ?c ?s ?sLabel ?cap ?when ?start WHERE { ${VALUES}
  ?c p:P115 ?st . ?st ps:P115 ?s ; a wikibase:BestRank . FILTER NOT EXISTS { ?st pq:P582 ?end } OPTIONAL { ?st pq:P580 ?start }
  OPTIONAL { ?s p:P1083 ?cs . ?cs ps:P1083 ?cap ; a wikibase:BestRank . OPTIONAL { ?cs pq:P585 ?when } } ${LABEL} }`);

const of = (rows: Row[], q: string) => rows.filter((r) => r.c!.endsWith(`/${q}`));
const uniq = <T>(a: T[]) => [...new Set(a)];
const out = Object.fromEntries(ids.map(({ wikidata: q }) => [q, {
  founded: uniq(of(founded, q).map((r) => new Date(r.v!).getUTCFullYear())).filter(Number.isFinite).sort(),
  city: uniq(of(cities, q).map((r) => r.vLabel!)),
  colours: uniq(of(colours, q).map((r) => `#${r.v!.toUpperCase()}`)),
  venues: of(venues, q).map((r) => ({
    name: r.sLabel!, id: r.s!.split("/").pop()!, since: r.start?.slice(0, 10) ?? null,
    capacity: r.cap ? Number(r.cap) : null, capacityDate: r.when?.slice(0, 10) ?? null,
  })),
}]));
writeFileSync(new URL("../data/pulled/wikidata-clubs.json", import.meta.url),
  JSON.stringify({ pulled: new Date().toISOString().slice(0, 10), clubs: out }, null, 1) + "\n");
const have = (f: (c: (typeof out)[string]) => boolean) => Object.values(out).filter(f).length;
console.log(`${ids.length} clubs: founded ${have((c) => c.founded.length > 0)}, city ${have((c) => c.city.length > 0)}, stadium ${have((c) => c.venues.length > 0)}, one stadium ${have((c) => uniq(c.venues.map((v) => v.id)).length === 1)}, capacity ${have((c) => c.venues.some((v) => v.capacity))}, colours ${have((c) => c.colours.length > 0)}`);
