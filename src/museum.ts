// The tour through a club's museum: an ordered list of stops, each with a few sentences and one exhibit.
// 24 clubs have hand-written stories; every other club gets a shorter tour made only from facts the atlas already holds.
import museumData from "../data/museums.json" with { type: "json" };
import rivalryData from "../data/rivalries.json" with { type: "json" };
import { arcsOf, type Graph, type PlacedNode } from "./nav.ts";
import type { Id } from "./types.ts";

export interface Museum {
  club: Id; source: string; asOf: string;
  backstory: { title: string; text: string; source?: string }[];
  glory: { from: number; to: number; title: string; text: string; trophies: string[]; source?: string }[];
}
export interface Rivalry {
  id: string; name: string | null; clubs: [string, string]; source: string; asOf: string; origin?: string[];
  story?: { title: string; text: string }[];
  record?: { value: { wins: [number, number]; draws: number }; asOf: string; source: string; note?: string };
}
export const museums = museumData as Museum[], rivalries = rivalryData as unknown as Rivalry[];

export type Room = "Backstory" | "Glory days" | "Rivals" | "Connections";
export type Exhibit =
  | { kind: "shirt"; year: string; line: string }
  | { kind: "cups"; cups: string[]; year: string }
  | { kind: "duel"; other: string; wins?: [number, number]; draws?: number } // `other` is a node id, or a plain name when the rival is not in the atlas
  | { kind: "shirts"; ids: Id[] }
  | { kind: "season"; names: string[] };
export interface Stop { room: Room; title: string; text: string; source?: string; asOf?: string; note?: string; exhibit: Exhibit; visit?: Id[]; photo?: string /* key of a glory-day photograph */ }

type ClubNode = Extract<PlacedNode, { kind: "club" }>;
const yearIn = (text: string) => text.match(/\b(18|19|20)\d\d\b/)?.[0];
const ORIGIN: Record<string, string> = { "same-city": "They share a city", region: "Two parts of the country face each other", "title-race": "They keep fighting for the same titles", breakaway: "One club broke away from the other", class: "They stood for different sides of society", politics: "Politics set them apart" };

export function tour(g: Graph, id: Id): { stops: Stop[]; written: boolean } {
  const club = g.byId.get(id) as ClubNode, own = museums.find((m) => m.club === id), stops: Stop[] = [];
  const founded = club.founded?.value, place = club.city?.value, home = club.stadium?.value, line = place ?? club.country;

  if (own) for (const b of own.backstory) stops.push({ room: "Backstory", title: b.title, text: b.text, source: b.source ?? own.source, asOf: own.asOf, exhibit: { kind: "shirt", year: yearIn(b.text) ?? String(founded ?? ""), line } });
  else {
    const from = club.founded ?? club.city, ground = home && `${home.name}${home.capacity ? `, which holds ${home.capacity.toLocaleString("en")} people` : ""}`;
    const text = [founded ? `${club.name} were founded in ${founded}${place ? ` in ${place}` : ""}.` : place ? `${club.name} come from ${place}.` : `${club.name} play in ${g.byId.get(club.parent!)!.name}.`, ground && `Their home is ${ground}.`].filter(Boolean).join(" ");
    stops.push({ room: "Backstory", title: founded ? `Since ${founded}` : "Where they come from", text, source: from?.source, asOf: from?.asOf, exhibit: { kind: "shirt", year: String(founded ?? ""), line } });
  }

  if (own) for (const [i, e] of own.glory.entries()) stops.push({ room: "Glory days", photo: `${id}/${i}`, title: e.title, text: e.text, source: e.source ?? own.source, asOf: own.asOf, exhibit: { kind: "cups", cups: e.trophies, year: e.from === e.to ? String(e.from) : `${e.from}–${e.to}` } });
  else if (club.titles) {
    const n = club.titles.value;
    stops.push({ room: "Glory days", title: n ? `Champions ${n === 1 ? "once" : `${n} times`}` : "A place kept free", source: club.titles.source, asOf: club.titles.asOf, note: club.titles.note,
      text: n ? `${club.name} have won the national championship ${n === 1 ? "once" : `${n} times`}.` : `${club.name} have not won the national championship yet. The space is kept free.`,
      exhibit: { kind: "cups", cups: n ? ["League"] : [], year: n ? `${n} ${n === 1 ? "title" : "titles"}` : "Not yet" } });
  }

  for (const r of rivalries.filter((r) => r.clubs.includes(id))) {
    const at = r.clubs.indexOf(id), other = r.clubs[1 - at], node = g.byId.get(other), name = node?.name ?? other, rec = r.record;
    const wins = rec && ([rec.value.wins[at], rec.value.wins[1 - at]] as [number, number]);
    const exhibit: Exhibit = { kind: "duel", other, wins, draws: rec?.value.draws }, visit = node ? [node.id] : undefined;
    const why = (r.origin ?? []).map((o) => ORIGIN[o]).filter(Boolean).slice(0, 2).join(". ");
    const told = r.story ?? [{ title: r.name ?? `Against ${name}`, text: `${r.name ? `The ${r.name.replace(/^The /, "")} is the meeting of ${club.name} and ${name}.` : `${name} are the great rivals of ${club.name}.`}${why ? ` ${why}.` : ""}` }];
    told.forEach((s, i) => stops.push({ room: "Rivals", title: s.title, text: i || !r.story || !r.name ? s.text : `${r.name}: ${club.name} against ${name}. ${s.text}`, source: r.source, asOf: r.asOf, note: rec && i === told.length - 1 ? rec.note : undefined, exhibit, visit }));
  }

  const city = club.city?.value, near = city ? g.nodes.filter((n) => n.kind === "club" && n.id !== id && n.city?.value === city && n.country === club.country).map((n) => n.id) : [];
  if (near.length) stops.push({ room: "Connections", title: `Neighbours in ${city}`, text: `${near.length === 1 ? "One more club" : `${near.length} more clubs`} from ${city} ${near.length === 1 ? "plays" : "play"} at the top level.`, source: club.city!.source, asOf: club.city!.asOf, exhibit: { kind: "shirts", ids: near.slice(0, 6) }, visit: near });
  const season = arcsOf(g, id).filter((e) => e.from === id && (e.type === "plays-in" || e.type === "qualifies-for")), league = g.byId.get(club.parent!)!;
  const names = [...new Set([league.name, ...season.map((e) => g.byId.get(e.to)!.name)])];
  stops.push({ room: "Connections", title: "What they play for", text: names.length === 1 ? `This season ${club.name} play in one competition of this atlas: ${names[0]}.` : `This season ${club.name} play in ${names.length} competitions: ${names.slice(0, -1).join(", ")} and ${names.at(-1)}. In each of them they meet a different set of clubs.`, source: season[0]?.source, asOf: season[0]?.asOf, exhibit: { kind: "season", names } });
  return { stops, written: !!own };
}

/** What a trophy is made of on the shelf: championships gold, continental and world cups silver, the rest bronze. */
export const metalOf = (trophy: string) => /^(league|mls cup)\b/i.test(trophy) ? "#F0B838" : /europ|champions|uefa|libertadores|world|intercontinental|conference|sudamericana|recopa|concacaf|fairs|cup winners/i.test(trophy) ? "#DCE3EC" : "#D49A66";

export interface Cup { name: string; note: string; metal: string; photo?: string }
/** One trophy of each kind, with its years. A photograph stands in only where the real trophy already looked like that: the FA Cup since 1911, the European Cup since 1967. */
export function cups(won: string[], today = false): Cup[] {
  const kinds = new Map<string, string[]>();
  for (const w of won) { const [, name, year] = w.match(/^(.*?)(?: (\d{4}.*))?$/)!; kinds.set(name, [...(kinds.get(name) ?? []), ...(year ? [year] : [])]); }
  return [...kinds].map(([name, years], i) => {
    const latest = today ? 9999 : Math.max(0, ...years.map((y) => parseInt(y)));
    const photo = name === "FA Cup" && latest >= 1911 ? "fa-cup" : /^(European Cup|(UEFA )?Champions League)$/.test(name) && latest >= 1967 ? "ucl" : undefined;
    return { name, note: years.length > 3 ? `${years.length} times, ${years[0]} to ${years.at(-1)}` : years.join(", "), metal: today && !i ? "#F0B838" : metalOf(name), photo };
  });
}
/** The exhibit in words, for those who cannot see it. */
export const describe = (e: Exhibit, name: string, nameOf: (id: string) => string) => e.kind === "cups" ? cups(e.cups).filter((c) => c.note).map((c) => `${c.name}: ${c.note}`).join(". ") : e.kind === "duel" && e.wins ? `${name} ${e.wins[0]} wins, ${nameOf(e.other)} ${e.wins[1]} wins, ${e.draws} draws` : "";
