// Pure navigation rules shared by the 3D scene, the outline and the stories.
import type { AtlasNode, Confed, Edge, Id, StoryStep } from "./types.ts";

export type Vec3 = [number, number, number];
/** `pos` is a place in the old drawn scene; `at` is the real one on Earth, longitude and latitude. */
export type PlacedNode = AtlasNode & { pos: Vec3; at?: [number, number] };
export type Role = "selected" | "child" | "ancestor" | "sibling" | "pillar" | "linked";

export interface Graph {
  nodes: PlacedNode[];
  byId: Map<Id, PlacedNode>;
  children: Map<Id | null, PlacedNode[]>;
  edges: Edge[];
}

export function makeGraph(nodes: PlacedNode[], edges: Edge[] = []): Graph {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const children = new Map<Id | null, PlacedNode[]>();
  for (const n of nodes) children.set(n.parent, [...(children.get(n.parent) ?? []), n]);
  return { nodes, byId, children, edges };
}

/** From the top down, ending with the node itself. */
export function trail(g: Graph, id: Id | null): PlacedNode[] {
  const out: PlacedNode[] = [];
  for (let n = id ? g.byId.get(id) : undefined; n; n = n.parent ? g.byId.get(n.parent) : undefined) out.unshift(n);
  return out;
}

/** What is on show for a selection. Everything else folds into its parent. */
export function visibleSet(g: Graph, id: Id | null): Map<Id, Role> {
  const out = new Map<Id, Role>();
  const node = id ? g.byId.get(id) : undefined;
  if (!node) {
    for (const n of g.nodes) if (n.kind === "body" || n.kind === "confederation") out.set(n.id, "pillar");
    return out;
  }
  // Only siblings of the same kind stay, so a confederation is not crowded by FIFA's tournaments, and a country not by fifty flags.
  for (const s of g.children.get(node.parent) ?? []) if (s.kind === node.kind && !(s.kind === "association" && s.depth === "listed")) out.set(s.id, "sibling");
  for (const a of trail(g, node.id)) out.set(a.id, "ancestor");
  for (const c of g.children.get(node.id) ?? []) out.set(c.id, "child");
  out.set(node.id, "selected");
  return out;
}

/** The arcs worth showing for a node. Those that would bury it (211 countries on the World Cup) are only shown from the other end. */
export function arcsOf(g: Graph, id: Id): Edge[] {
  return g.edges.filter((e) => {
    if (e.from === id) return true;
    if (e.to !== id) return false;
    const from = g.byId.get(e.from)!, to = g.byId.get(e.to)!;
    const domestic = (n: PlacedNode) => n.kind === "competition" && n.scope === "domestic";
    return from.kind !== "association" && from.parent !== id && !(domestic(from) && !domestic(to));
  });
}

const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ø/gi, "o").replace(/ł/gi, "l").replace(/ı/g, "i").toLowerCase();
/** Best matches first: the whole name, then its start, then the start of a later word, then anywhere. Accents are ignored. */
export function search(g: Graph, query: string, max = 7): PlacedNode[] {
  const q = plain(query.trim());
  if (!q) return [];
  const score = (name: string) => { const s = plain(name); return s === q ? 0 : s.startsWith(q) ? 1 : s.includes(" " + q) ? 2 : s.includes(q) ? 3 : 9; };
  return g.nodes.map((n) => ({ n, s: Math.min(...[n.name, ...(n.aliases ?? []), ...(n.kind === "association" ? [n.fifaCode] : []), ...(n.kind === "club" && n.fullName ? [n.fullName.value] : [])].map(score)) }))
    .filter((r) => r.s < 9).sort((a, b) => a.s - b.s || a.n.name.length - b.n.name.length).slice(0, max).map((r) => r.n);
}

export interface View { visible: Map<Id, Role>; arcs: Edge[]; frame: Id[] }

/** Everything on screen for a selection or a story step: what is shown, which arcs glow, what the camera frames. */
export function viewOf(g: Graph, id: Id | null, step?: StoryStep): View {
  const base = visibleSet(g, id);
  if (!id) return { visible: base, arcs: [], frame: [...base.keys()] };
  const kids = (g.children.get(id) ?? []).map((n) => n.id);
  if (step) {
    const cast = new Set([id, ...step.highlight]);
    const visible = new Map<Id, Role>();
    for (const n of trail(g, id)) visible.set(n.id, "ancestor");
    if (step.open) for (const k of kids) visible.set(k, "child");
    for (const c of cast) visible.set(c, "linked");
    visible.set(id, "selected");
    return { visible, // When a club is the subject, only its own roads and its country's are drawn.
      arcs: g.edges.filter((e) => cast.has(e.from) && cast.has(e.to) && !(g.byId.get(id)!.kind === "club" && e.from.startsWith("league:"))), frame: [...cast, ...(step.open ? kids : [])] };
  }
  const arcs = arcsOf(g, id), ends = arcs.map((e) => (e.from === id ? e.to : e.from));
  for (const e of ends) if (base.get(e) !== "ancestor" && base.get(e) !== "child") base.set(e, "linked");
  return { visible: base, arcs, frame: [id, ...kids, ...(kids.length ? [] : ends)] };
}

export function confedOf(g: Graph, id: Id): Confed | null {
  const c = trail(g, id).find((n) => n.kind === "confederation");
  return c?.kind === "confederation" ? c.code : null;
}

/**
 * Closest camera that keeps every point in view, looking along -dir at the middle of the points.
 * tanH and tanV are the half-angle tangents of the free part of the screen.
 */
export function fitCamera(points: Vec3[], dir: Vec3, tanH: number, tanV: number, pad: number) {
  const len = Math.hypot(...dir);
  const f: Vec3 = [dir[0] / len, dir[1] / len, dir[2] / len]; // towards the camera
  const rl = Math.hypot(f[2], f[0]);
  const r: Vec3 = [f[2] / rl, 0, -f[0] / rl];
  const u: Vec3 = [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]];
  const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const mid = [0, 1, 2].map((k) => {
    const v = points.map((p) => p[k]);
    return (Math.min(...v) + Math.max(...v)) / 2;
  }) as Vec3;
  let dist = 0;
  for (const p of points) {
    const d: Vec3 = [p[0] - mid[0], p[1] - mid[1], p[2] - mid[2]];
    const x = Math.abs(dot(d, r)) + pad, y = Math.abs(dot(d, u)) + pad;
    dist = Math.max(dist, x / tanH + dot(d, f), y / tanV + dot(d, f));
  }
  return { target: mid, dist, position: [mid[0] + f[0] * dist, mid[1] + f[1] * dist, mid[2] + f[2] * dist] as Vec3 };
}
