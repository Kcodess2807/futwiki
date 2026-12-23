// Turns data/*.json into src/generated/graph.json: every node with a fixed place in the scene.
// The international game hangs in the air, highest at the top; countries, their leagues and clubs stand on the grass.
// Horizontal place is rough geography. Same input, same output.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import type { AtlasNode, Confed } from "../src/types.ts";
import type { PlacedNode, Vec3 } from "../src/nav.ts";
import { loadEdges } from "./edges.ts";
import { loadNodes } from "./validate.ts";

const Y = { global: 50, globalComp: 42, confed: 28 }; // everything else stands on the grass, at 0
const BACK = -72; // the top of the game sits behind the confederations, so it never blocks them
// x is east, z is south, as on a map lying on the pitch.
const PLACE: Record<Confed, [number, number]> = {
  concacaf: [-78, -30], conmebol: [-50, 34], uefa: [0, -38], caf: [6, 32], afc: [68, -22], ofc: [84, 34],
};

export function place(nodes: AtlasNode[]): PlacedNode[] {
  const pos = new Map<string, Vec3>([["body:fifa", [0, Y.global, BACK]], ["body:ifab", [40, Y.global + 4, BACK]]]);
  for (const n of nodes) if (n.kind === "confederation") pos.set(n.id, [PLACE[n.code][0], Y.confed, PLACE[n.code][1]]);
  for (const n of nodes) {
    if (n.kind !== "competition" || n.scope === "domestic") continue;
    const peers = nodes.filter((m) => m.kind === "competition" && m.parent === n.parent);
    if (n.scope === "continental") peers.sort((a, b) => +(a.kind === "competition" && a.entrants === "clubs") - +(b.kind === "competition" && b.entrants === "clubs")); // countries' cups left, clubs' cups right
    const top = n.scope === "global";
    const i = peers.indexOf(n);
    // FIFA's own tournaments fan out in front of it; a confederation's stand in a row on the grass beneath it.
    pos.set(n.id, top
      ? [-46 + (i * 92) / (peers.length - 1), Y.globalComp, BACK + 12 + 12 * Math.sin((i / (peers.length - 1)) * Math.PI)]
      : [pos.get(n.parent!)![0] + (i - (peers.length - 1) / 2) * 7, 0, pos.get(n.parent!)![2] + 16]);
  }
  // Associations: the listed ones stand in rows like flags outside a stadium, the ten deep countries in front of them with room for their clubs.
  for (const c of nodes) {
    if (c.kind !== "confederation") continue;
    const [x, , z0] = pos.get(c.id)!, z = z0 + 8; // a little forward, clear of the cups
    const mine = nodes.filter((n) => n.kind === "association" && n.parent === c.id);
    const listed = mine.filter((n) => n.kind === "association" && n.depth === "listed"), deep = mine.filter((n) => !listed.includes(n));
    const cols = Math.ceil(Math.sqrt(listed.length * 2.4));
    listed.forEach((n, i) => {
      const row = Math.floor(i / cols), inRow = Math.min(cols, listed.length - row * cols);
      pos.set(n.id, [x + ((i % cols) - (inRow - 1) / 2) * 5.2, 0, z - 4 - row * 5.6]);
    });
    const gap = 28 * (deep.length - 1), R = Math.max(26, gap / (Math.PI * 1.25)), spread = gap / R;
    deep.forEach((n, i) => {
      const a = Math.PI / 2 + spread / 2 - (deep.length > 1 ? (i / (deep.length - 1)) * spread : 0);
      pos.set(n.id, [x + Math.cos(a) * R, 0, z + Math.sin(a) * R]);
    });
  }
  for (const n of nodes) {
    if (n.kind !== "competition" || n.scope !== "domestic") continue;
    const [x, , z] = pos.get(n.parent!)!;
    pos.set(n.id, [x + (n.form === "cup" ? 23 : n.tier === 1 ? 8.5 : 16), 0, z + 2]); // a row beside the flag: top league, second league, cup
  }
  for (const l of nodes) {
    if (l.kind !== "competition" || l.tier !== 1) continue;
    const [x, , z] = pos.get(l.id)!;
    // Lined up on the grass in front of their league, in alphabetical order, with room for a name under every shirt.
    // Seen from above the order reads downwards: country, its league and cup, the clubs.
    const mine = nodes.filter((n) => n.kind === "club" && n.parent === l.id).sort((a, b) => a.name.localeCompare(b.name, "en"));
    const cols = mine.length > 24 ? 6 : 5;
    mine.forEach((n, i) => {
      const row = Math.floor(i / cols), inRow = Math.min(cols, mine.length - row * cols);
      pos.set(n.id, [x + ((i % cols) - (inRow - 1) / 2) * 8.8, 0, z + 17 + row * 13]);
    });
  }
  return nodes.map((n) => {
    const p = pos.get(n.id);
    if (!p) throw new Error(`${n.id} has no place in the layout`);
    return { ...n, pos: p.map((v) => Math.round(v * 100) / 100) as Vec3 };
  });
}

if (import.meta.main) {
  const { places } = JSON.parse(readFileSync(new URL("../data/places.json", import.meta.url), "utf8")) as { places: Record<string, { at: [number, number] }> };
  const nodes = loadNodes(), placed = place(nodes).map((n) => (places[n.id] ? { ...n, at: places[n.id].at } : n)), edges = loadEdges(nodes);
  mkdirSync(new URL("../src/generated/", import.meta.url), { recursive: true });
  writeFileSync(new URL("../src/generated/graph.json", import.meta.url), JSON.stringify({ nodes: placed, edges }));
  console.log(`placed ${placed.length} nodes, ${edges.length} arcs`);
}
