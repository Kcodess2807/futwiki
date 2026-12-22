// Turns data/*.json into src/generated/graph.json: every node with a fixed place in the scene.
// Height is rank in the structure; horizontal place is rough geography. Same input, same output.
import { mkdirSync, writeFileSync } from "node:fs";
import type { AtlasNode, Confed } from "../src/types.ts";
import type { PlacedNode, Vec3 } from "../src/nav.ts";
import { loadNodes } from "./validate.ts";

const Y = { global: 80, globalComp: 68, confed: 45, continentalComp: 36 };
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
  const pos = new Map<string, Vec3>([["body:fifa", [0, Y.global, BACK]], ["body:ifab", [36, Y.global, BACK]]]);
  for (const n of nodes) if (n.kind === "confederation") pos.set(n.id, [PLACE[n.code][0], Y.confed, PLACE[n.code][1]]);
  for (const n of nodes) {
    if (n.kind !== "competition" || n.scope === "domestic") continue;
    const peers = nodes.filter((m) => m.kind === "competition" && m.parent === n.parent);
    const top = n.scope === "global";
    pos.set(n.id, ring(pos.get(n.parent!)!, top ? Y.globalComp : Y.continentalComp, top ? 17 : 15, peers.indexOf(n), peers.length));
  }
  return nodes.map((n) => {
    const p = pos.get(n.id);
    if (!p) throw new Error(`${n.id} has no place in the layout`);
    return { ...n, pos: p.map((v) => Math.round(v * 100) / 100) as Vec3 };
  });
}

if (import.meta.main) {
  const placed = place(loadNodes());
  mkdirSync(new URL("../src/generated/", import.meta.url), { recursive: true });
  writeFileSync(new URL("../src/generated/graph.json", import.meta.url), JSON.stringify(placed));
  console.log(`placed ${placed.length} nodes`);
}
