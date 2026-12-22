// Pure navigation rules shared by the 3D scene, the outline and the stories.
import type { AtlasNode, Confed, Id } from "./types.ts";

export type Vec3 = [number, number, number];
export type PlacedNode = AtlasNode & { pos: Vec3 };
export type Role = "selected" | "child" | "ancestor" | "sibling" | "pillar";

export interface Graph {
  nodes: PlacedNode[];
  byId: Map<Id, PlacedNode>;
  children: Map<Id | null, PlacedNode[]>;
}

export function makeGraph(nodes: PlacedNode[]): Graph {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const children = new Map<Id | null, PlacedNode[]>();
  for (const n of nodes) children.set(n.parent, [...(children.get(n.parent) ?? []), n]);
  return { nodes, byId, children };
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
  // Only siblings of the same kind stay, so a confederation is not crowded by FIFA's tournaments.
  for (const s of g.children.get(node.parent) ?? []) if (s.kind === node.kind) out.set(s.id, "sibling");
  for (const a of trail(g, node.id)) out.set(a.id, "ancestor");
  for (const c of g.children.get(node.id) ?? []) out.set(c.id, "child");
  out.set(node.id, "selected");
  return out;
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
