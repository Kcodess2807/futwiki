// What the planet shows for each place: which points light up, where the camera hovers and which links are drawn. Pure rules, no drawing.
import { confedOf, trail, type Graph, type PlacedNode } from "../nav.ts";
import type { Confed, Id } from "../types.ts";

export type Spot = [number, number]; // longitude, latitude
export interface View {
  aim: Spot;
  dist: number; // height above the ground; the planet's radius is 10
  back: number; // how many degrees south of the aim the camera hangs, so it looks across the land and not straight down
  lit: PlacedNode[]; // the points that matter here, most important first
  links: [PlacedNode, PlacedNode][];
  kind: "world" | "countries" | "clubs" | "club";
}

export const CONTINENT: Record<Confed, { name: string; at: Spot; dist: number }> = {
  uefa: { name: "Europe", at: [14, 51], dist: 7 }, conmebol: { name: "South America", at: [-62, -17], dist: 13 }, concacaf: { name: "North America", at: [-88, 30], dist: 13 },
  caf: { name: "Africa", at: [18, 4], dist: 14 }, afc: { name: "Asia", at: [92, 25], dist: 13.5 }, ofc: { name: "Oceania", at: [174, -20], dist: 11 },
};
/** Sharper cut-outs of the Earth picture: west, south, width, height in degrees. Keep in step with scripts/earth-photo.cjs. */
export const BOXES = { europe: [-14, 35, 34, 25], usa: [-126, 23, 62, 30], south: [-74, -42, 40, 42] } as const;
export const boxAt = ([lon, lat]: Spot) => (Object.keys(BOXES) as (keyof typeof BOXES)[]).find((k) => { const [w, s, dw, dh] = BOXES[k]; return lon > w && lon < w + dw && lat > s && lat < s + dh; }) ?? null;

const rad = Math.PI / 180;
/** Degrees between two places, the short way round. */
export const apart = (a: Spot, b: Spot) => Math.acos(Math.min(1, Math.max(-1, Math.sin(a[1] * rad) * Math.sin(b[1] * rad) + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.cos((a[0] - b[0]) * rad)))) / rad;
/** The nearest equivalent of a longitude, so the planet never spins the long way round. */
export const nearLon = (lon: number, to: number) => lon + 360 * Math.round((to - lon) / 360);
/** Close to the ground the camera looks across it; from far away almost straight down. */
export const backOff = (dist: number) => 22 * (1 - Math.exp(-dist / 3.5));

const mid = (v: number[]) => (Math.min(...v) + Math.max(...v)) / 2, span = (v: number[]) => Math.max(...v) - Math.min(...v);
function frame(spots: Spot[], least: number): Pick<View, "aim" | "dist"> {
  const lons = spots.map((s) => nearLon(s[0], spots[0][0])), lats = spots.map((s) => s[1]), aim: Spot = [mid(lons), mid(lats)];
  return { aim, dist: Math.min(13, Math.max(least, Math.max(span(lats), span(lons) * Math.cos(aim[1] * rad) * 0.8) * 0.3)) };
}

export function viewAt(g: Graph, id: Id | null): View {
  const node = id ? g.byId.get(id) : undefined, members = g.nodes.filter((n) => n.kind === "association"), clubsOf = (country: Id) => g.nodes.filter((n) => n.kind === "club" && n.leagueCountry === country);
  const world: View = { aim: [14, 24], dist: 23.5, back: 0, lit: members, links: [], kind: "world" };
  const whole = (v: Pick<View, "aim" | "dist" | "lit" | "kind"> & Partial<View>): View => ({ back: backOff(v.dist), links: [], ...v });
  const rivals = (list: PlacedNode[]) => { const ids = new Set(list.map((n) => n.id)); return g.edges.filter((e) => e.type === "rival-of" && ids.has(e.from) && ids.has(e.to)).map((e) => [g.byId.get(e.from)!, g.byId.get(e.to)!] as [PlacedNode, PlacedNode]); };
  if (!node || node.kind === "body") return world;
  const code = confedOf(g, node.id), land = code ? CONTINENT[code] : null;
  if (node.kind === "confederation") return whole({ aim: land!.at, dist: land!.dist, lit: members.filter((m) => m.parent === node.id), kind: "countries" });
  if (node.kind === "association") {
    const clubs = clubsOf(node.id);
    if (clubs.length) return whole({ ...frame(clubs.map((c) => c.at!), 1), lit: clubs, links: rivals(clubs), kind: "clubs" });
    const near = members.filter((m) => m.id !== node.id && m.parent === node.parent).map((m) => [apart(m.at!, node.at!), m] as const).sort((a, b) => a[0] - b[0]); // as far out as it takes to see a few neighbours
    return whole({ aim: node.at!, dist: Math.min(9, Math.max(1.6, (near[2]?.[0] ?? 20) * 0.32)), lit: [node, ...near.map((n) => n[1])], kind: "countries" });
  }
  if (node.kind === "competition") {
    if (node.country) { const clubs = clubsOf(node.country); return whole({ ...frame(clubs.map((c) => c.at!), 1), lit: clubs, links: rivals(clubs), kind: "clubs" }); }
    const from = [...new Set(g.edges.filter((e) => e.to === node.id).map((e) => e.from))].map((f) => g.byId.get(f)!).filter((n) => n.at && n.kind === (node.entrants === "clubs" ? "club" : "association"));
    const holder = node.holder?.value.node ? g.byId.get(node.holder.value.node) : undefined;
    if (from.length && node.entrants === "clubs") {
      const lit = holder?.at ? [holder, ...from.filter((c) => c !== holder)] : from, links = holder?.at && from.includes(holder) ? lit.slice(1).map((c) => [c, holder] as [PlacedNode, PlacedNode]) : [];
      return land ? whole({ ...frame(lit.map((c) => c.at!), 3), lit, links, kind: "clubs" }) : { ...world, lit, kind: "clubs" };
    }
    if (!land) return world;
    return whole({ aim: land.at, dist: land.dist, lit: node.entrants === "national-teams" && from.length ? from : members.filter((m) => m.parent === node.parent), kind: "countries" });
  }
  const rival = g.edges.filter((e) => e.type === "rival-of" && (e.from === node.id || e.to === node.id)).map((e) => g.byId.get(e.from === node.id ? e.to : e.from)!).filter((n) => n.at);
  const own = [node, ...rival];
  return whole({ ...frame(own.map((c) => c.at!), 0.55), lit: own, links: rival.map((r) => [node, r]), kind: "club" });
}

/** Scrolling out goes one level up; the governing body and the world look the same, so it is skipped. */
export const above = (g: Graph, id: Id | null): Id | null => { const p = trail(g, id).at(-2); return !p || p.kind === "body" ? null : p.id; };
/** Diving at a point opens the continent, country or club under it. */
export const into = (from: Id | null, n: PlacedNode, g: Graph): Id | null => (!from || g.byId.get(from)?.kind === "body") && n.kind === "association" ? n.parent : n.id;

/** The countries whose player has a free photograph in the national shirt, in the order the ball reaches them. */
export const PLAYERS: [Id, string][] = [["assoc:arg", "messi"], ["assoc:mar", "hakimi"], ["assoc:eng", "saka-eng"], ["assoc:jpn", "kubo"], ["assoc:usa", "pulisic"]];
/** The reigning champion of a country's top league. */
export function championOf(g: Graph, country: Id) {
  const league = (g.children.get(country) ?? []).find((n) => n.kind === "competition" && n.form === "league" && n.tier === 1), held = league?.kind === "competition" ? league.holder : null, club = held?.value.node ? g.byId.get(held.value.node) : undefined;
  return league?.kind === "competition" && held && club ? { league, held, club } : undefined;
}
/** Where the ball is passed: between players on the world, otherwise between the most successful places that have a picture. */
export function routeOf(g: Graph, view: View, pictured: (id: Id) => boolean): Id[] {
  if (view.kind === "world") return PLAYERS.map((p) => p[0]);
  if (view.kind === "club") return view.lit.slice(0, 5).map((n) => n.id);
  if (view.kind === "countries") return view.lit.filter((n) => { const c = championOf(g, n.id); return c && pictured(c.club.id); }).map((n) => n.id).slice(0, 6);
  const titles = (n: PlacedNode) => (n.kind === "club" && n.titles?.value) || 0;
  return view.lit.filter((n) => pictured(n.id)).sort((a, b) => titles(b) - titles(a) || a.name.localeCompare(b.name)).slice(0, 6).map((n) => n.id);
}
