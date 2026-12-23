// Turns data/*.json into src/generated/graph.json: every node with a fixed place in the scene.
// Height is rank in the structure; horizontal place is rough geography. Same input, same output.
import { mkdirSync, writeFileSync } from "node:fs";
import type { AtlasNode, Confed } from "../src/types.ts";
import type { PlacedNode, Vec3 } from "../src/nav.ts";
import { loadEdges } from "./edges.ts";
import { loadNodes } from "./validate.ts";

const Y = { global: 80, globalComp: 68, confed: 45, continentalComp: 36, assoc: 23, tier1: 16, cup: 19.5, tier2: 14, club: 1.5 };
const BACK = -72; // the top of the game sits behind the confederations, so it never blocks them
// x is east, z is south, as on a map lying on the pitch.
const PLACE: Record<Confed, [number, number]> = {
  concacaf: [-78, -30], conmebol: [-50, 34], uefa: [0, -38], caf: [6, 32], afc: [68, -22], ofc: [84, 34],
};

const ring = (c: Vec3, y: number, r: number, i: number, n: number): Vec3 => {
  const a = ((i + 0.5) / n) * Math.PI * 2 - Math.PI / 2; // half a step round, so none hides behind the parent
  return [c[0] + Math.cos(a) * r, y, c[2] + Math.sin(a) * r];
};

export function place(nodes: AtlasNode[]): PlacedNode[] {
  const pos = new Map<string, Vec3>([["body:fifa", [0, Y.global, BACK]], ["body:ifab", [40, Y.global + 4, BACK]]]);
  for (const n of nodes) if (n.kind === "confederation") pos.set(n.id, [PLACE[n.code][0], Y.confed, PLACE[n.code][1]]);
  for (const n of nodes) {
    if (n.kind !== "competition" || n.scope === "domestic") continue;
    const peers = nodes.filter((m) => m.kind === "competition" && m.parent === n.parent);
    const top = n.scope === "global";
    const i = peers.indexOf(n);
    // FIFA's own tournaments fan out in front of it; a confederation's form a ring beneath it.
    pos.set(n.id, top
      ? [-46 + (i * 92) / (peers.length - 1), Y.globalComp, BACK + 12 + 12 * Math.sin((i / (peers.length - 1)) * Math.PI)]
      : ring(pos.get(n.parent!)!, Y.continentalComp, 19, i, peers.length));
  }
  // Associations: the listed ones fill a disc, the ten deep countries stand on its front edge with room for their clubs.
  for (const c of nodes) {
    if (c.kind !== "confederation") continue;
    const [x, , z0] = pos.get(c.id)!, z = z0 + 8; // a little forward, clear of the cups
    const mine = nodes.filter((n) => n.kind === "association" && n.parent === c.id);
    const listed = mine.filter((n) => n.kind === "association" && n.depth === "listed"), deep = mine.filter((n) => !listed.includes(n));
    listed.forEach((n, i) => {
      const r = 3.3 * Math.sqrt(i + 0.6), a = i * 2.399963; // sunflower spacing: even at any size
      pos.set(n.id, [x + Math.cos(a) * r, Y.assoc, z + Math.sin(a) * r]);
    });
    const gap = 28 * (deep.length - 1), R = Math.max(3.3 * Math.sqrt(listed.length) + 13, gap / (Math.PI * 1.25)), spread = gap / R;
    deep.forEach((n, i) => {
      const a = Math.PI / 2 + spread / 2 - (deep.length > 1 ? (i / (deep.length - 1)) * spread : 0);
      pos.set(n.id, [x + Math.cos(a) * R, Y.assoc, z + Math.sin(a) * R]);
    });
  }
  for (const n of nodes) {
    if (n.kind !== "competition" || n.scope !== "domestic") continue;
    const [x, , z] = pos.get(n.parent!)!;
    pos.set(n.id, n.form === "cup" ? [x + 9, Y.cup, z] : n.tier === 1 ? [x, Y.tier1, z] : [x - 7, Y.tier2, z]);
  }
  for (const l of nodes) {
    if (l.kind !== "competition" || l.tier !== 1) continue;
    const [x, , z] = pos.get(l.id)!;
    // Lined up like a team photo, in alphabetical order: rows of five, each row behind standing higher, all in front of the league.
    const mine = nodes.filter((n) => n.kind === "club" && n.parent === l.id).sort((a, b) => a.name.localeCompare(b.name, "en"));
    const rows = Math.ceil(mine.length / 5), rise = Math.min(2.9, 12.5 / (rows - 1)); // room for a name under every shirt
    mine.forEach((n, i) => {
      const row = Math.floor(i / 5), inRow = Math.min(5, mine.length - row * 5), up = rows - 1 - row;
      pos.set(n.id, [x + ((i % 5) - (inRow - 1) / 2) * 5.6, Y.club + up * rise, z + 3 + row * 6.4]);
    });
  }
  return nodes.map((n) => {
    const p = pos.get(n.id);
    if (!p) throw new Error(`${n.id} has no place in the layout`);
    return { ...n, pos: p.map((v) => Math.round(v * 100) / 100) as Vec3 };
  });
}

if (import.meta.main) {
  const nodes = loadNodes(), placed = place(nodes), edges = loadEdges(nodes);
  mkdirSync(new URL("../src/generated/", import.meta.url), { recursive: true });
  writeFileSync(new URL("../src/generated/graph.json", import.meta.url), JSON.stringify({ nodes: placed, edges }));
  console.log(`placed ${placed.length} nodes, ${edges.length} arcs`);
}
