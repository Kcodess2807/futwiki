import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { makeGraph } from "../src/nav.ts";
import { tour } from "../src/museum.ts";
import { DOOR, inside, planOf, roomAt, WIDE, wayTo } from "../src/stage/plan.ts";

const { nodes, edges } = JSON.parse(readFileSync(new URL("../src/generated/graph.json", import.meta.url), "utf8")), g = makeGraph(nodes, edges);

test("every stop of every museum has a place on a wall, and nobody walks through one", () => {
  for (const n of g.nodes.filter((n) => n.kind === "club")) {
    const { stops } = tour(g, n.id), p = planOf(stops);
    stops.forEach((s, i) => { const b = p.bays[p.bayOf[i]], h = p.halls[b.room]; assert.equal(h.room, s.room); assert.ok(b.z < h.from - 2 && b.z > h.to + 2, `${n.id} stop ${i} hangs outside its room`); });
    for (const a of p.bays) for (const b of p.bays) if (a !== b && a.side === b.side) assert.ok(Math.abs(a.z - b.z) > 7, `${n.id} exhibits overlap`);
    for (const h of p.halls.slice(1)) assert.ok(Math.abs(inside(p, 6, h.from)[0]) < DOOR / 2);
    assert.ok(Math.abs(inside(p, 99, 99)[0]) < WIDE / 2 && roomAt(p, inside(p, 0, 99)[1]) === 0);
    const last = p.halls.length - 1, way = wayTo(p, [3, -1], [3, p.halls[last].to + 1]); assert.equal(way.length, last + 1); assert.ok(way.slice(0, -1).every(([x]) => x === 0));
  }
});
