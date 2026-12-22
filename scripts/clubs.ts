// Builds the club nodes: who plays where, Wikidata's facts, and hand-written facts on top.
import { existsSync, readFileSync } from "node:fs";
import type { Club, Confed, Fact } from "../src/types.ts";

const read = (f: string) => JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url), "utf8"));

interface Venue { name: string; id: string; since: string | null; capacity: number | null; capacityDate: string | null }
interface Pulled { founded: number[]; city: string[]; colours: string[]; venues: Venue[] }

// Clubs whose home is not in the country whose league they play in.
const ABROAD: Record<string, string> = {
  "club:monaco": "Monaco", "club:toronto": "Canada", "club:montreal": "Canada", "club:vancouver-whitecaps": "Canada",
};

// Wikidata records "red" or "green" as pure screen colours. These are the same names in cloth tones.
const CLOTH: Record<string, string> = { "#FF0000": "#D3202A", "#00FF00": "#0B8A43", "#0000FF": "#1B4FB5", "#FFFF00": "#FFD90F", "#007FFF": "#1E90E0", "#B2FFFF": "#BFE6F5", "#000000": "#16181C" };

export function clubs(): Club[] {
  if (!existsSync(new URL("../data/club-ids.json", import.meta.url))) return [];
  const ids = read("club-ids") as { id: string; name: string; league: string; wikidata: string; wikipedia: string }[];
  const { pulled, clubs: raw } = read("pulled/wikidata-clubs") as { pulled: string; clubs: Record<string, Pulled> };
  const hand = read("club-facts") as Record<string, Partial<Club>>;
  const rivalries = read("rivalries") as { name: string | null; clubs: [string, string] }[];
  const countries = new Map<string, { name: string; confederation: Confed }>(read("associations").map((a: any) => [a.id, a]));

  const the = (s: string) => (/^(United States|Netherlands)$/.test(s) ? `the ${s}` : s);
  return ids.map((c) => {
    const w = raw[c.wikidata];
    const leagueCountry = `assoc:${c.league.slice(7, 10)}`;
    const home = countries.get(leagueCountry)!;
    const country = ABROAD[c.id] ?? home.name;
    const wd = <T>(value: T | undefined | null, asOf = pulled, extra = {}): Fact<T> | null =>
      value == null ? null : { value, asOf, source: `https://www.wikidata.org/wiki/${c.wikidata}`, ...extra };
    // Newest current stadium; its newest capacity.
    const v = [...w.venues].sort((a, b) => (b.since ?? "").localeCompare(a.since ?? "") || (b.capacityDate ?? "").localeCompare(a.capacityDate ?? ""))[0];
    const h = hand[c.id] ?? {};
    const city = h.city !== undefined ? h.city : wd(w.city[0]);
    const rival = h.rival?.value;
    const derby = rivalries.find((r) => r.name && r.clubs.includes(c.id) && r.clubs.some((x) => x === (rival?.node ?? rival?.name)))?.name;
    const from = city && city.value !== country ? `${city.value}, ${the(country)}` : the(country);
    const colours = h.colours ?? (w.colours.length ? wd(w.colours.slice(0, 2)) : null);
    return {
      id: c.id, kind: "club", name: c.name, aliases: c.wikipedia === c.name ? undefined : [c.wikipedia], parent: c.league, wikidata: c.wikidata,
      summary: `${c.name} are a football club from ${from}.` +
        (country !== home.name ? ` They play in the league of ${the(home.name)}, not in one of their own.` : "") +
        (rival ? ` Their main rivals are ${rival.name}${!derby ? "" : /cup|copa/i.test(derby) ? `, and the two compete for the ${derby}` : `, and their meetings are known as ${/^(The|El|La|O|De|Der|Le) /.test(derby) ? "" : "the "}${derby}`}.` : ""),
      fullName: wd(c.wikipedia), country, leagueCountry, continental: home.confederation, city,
      founded: wd(w.founded[0], pulled, w.founded.length > 1 ? { note: `Sources also give ${w.founded.slice(1).join(", ")}.` } : {}),
      stadium: v ? wd({ name: v.name, capacity: v.capacity }, v.capacityDate ?? pulled) : null,
      titles: null, rival: null, ...h,
      colours: colours && { ...colours, value: colours.value.map((x) => CLOTH[x] ?? x) },
    } satisfies Club;
  });
}
