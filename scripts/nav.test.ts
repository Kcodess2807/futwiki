import assert from "node:assert/strict";
import { test } from "node:test";
import { fitCamera, makeGraph, trail, visibleSet, type Vec3 } from "../src/nav.ts";
import { place } from "./build-graph.ts";
import { loadNodes } from "./validate.ts";

const placed = place(loadNodes());
const g = makeGraph(placed);

test("layout is deterministic and nothing overlaps", () => {
  assert.deepEqual(place(loadNodes()), placed);
  for (const [i, a] of placed.entries())
    for (const b of placed.slice(i + 1)) {
      const d = Math.hypot(a.pos[0] - b.pos[0], a.pos[1] - b.pos[1], a.pos[2] - b.pos[2]);
      assert.ok(d > 3, `${a.id} and ${b.id} are ${d.toFixed(1)} apart`);
    }
});
test("children always sit below their parent", () => {
  for (const n of placed) if (n.parent) assert.ok(n.pos[1] < g.byId.get(n.parent)!.pos[1], n.id);
});
test("landing shows only the eight pillars", () => assert.equal(visibleSet(g, null).size, 8));
test("selecting UEFA unfolds only UEFA", () => {
  const v = visibleSet(g, "conf:uefa");
  assert.equal(v.get("conf:uefa"), "selected");
  assert.equal(v.get("body:fifa"), "ancestor");
  assert.equal(v.get("conf:caf"), "sibling");
  assert.equal(v.get("comp:uefa-champions-league"), "child");
  assert.ok(!v.has("comp:afcon") && !v.has("comp:fifa-world-cup"));
});
test("trail runs from the top down", () =>
  assert.deepEqual(trail(g, "comp:uefa-champions-league").map((n) => n.id), ["body:fifa", "conf:uefa", "comp:uefa-champions-league"]));
test("fitted camera keeps every point on screen, wide or narrow", () => {
  const pts = placed.map((n) => n.pos);
  for (const aspect of [16 / 9, 390 / 844]) {
    const tanV = Math.tan((22.5 * Math.PI) / 180), tanH = tanV * aspect;
    const dir: Vec3 = [0, 0, 1];
    const cam = fitCamera(pts, dir, tanH, tanV, 0);
    for (const p of pts) {
      const depth = cam.position[2] - p[2];
      assert.ok(Math.abs(p[0] - cam.position[0]) <= tanH * depth + 1e-6);
      assert.ok(Math.abs(p[1] - cam.position[1]) <= tanV * depth + 1e-6);
    }
  }
});
