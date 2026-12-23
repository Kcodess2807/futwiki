import assert from "node:assert/strict";
import { test } from "node:test";
import { fitCamera, makeGraph, search, trail, viewOf, visibleSet, type Vec3 } from "../src/nav.ts";
import { cups, tour } from "../src/museum.ts";
import { place } from "./build-graph.ts";
import { loadEdges, loadStories } from "./edges.ts";
import { loadNodes, validateLinks } from "./validate.ts";

const placed = place(loadNodes());
const g = makeGraph(placed);

test("layout is deterministic and nothing shown together overlaps", () => {
  assert.deepEqual(place(loadNodes()), placed);
  // Only one branch is unfolded at a time, so two countries may use the same grass. What must stay apart: brothers and sisters, and a child and its parent.
  for (const [i, a] of placed.entries())
    for (const b of placed.slice(i + 1)) {
      if (a.parent !== b.parent && a.parent !== b.id && b.parent !== a.id) continue;
      const d = Math.hypot(a.pos[0] - b.pos[0], a.pos[1] - b.pos[1], a.pos[2] - b.pos[2]);
      assert.ok(d > 3, `${a.id} and ${b.id} are ${d.toFixed(1)} apart`);
    }
});
test("the international game hangs by rank, the national game stands on the grass", () => {
  for (const n of placed) {
    const parent = n.parent ? g.byId.get(n.parent)! : undefined;
    if (parent && (parent.kind === "body" || parent.kind === "confederation")) assert.ok(n.pos[1] < parent.pos[1], n.id);
    if (n.kind === "association" || n.kind === "club" || (n.kind === "competition" && n.scope === "domestic")) assert.equal(n.pos[1], 0, n.id);
  }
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

test("search ignores accents, knows country codes and puts the best match first", () => {
  assert.equal(search(g, "sao paulo")[0].id, "club:sao-paulo");
  assert.equal(search(g, "arsenal")[0].id, "club:arsenal");
  assert.equal(search(g, "GER")[0].name, "Germany");
  assert.ok(search(g, "champions league").some((n) => n.id === "comp:uefa-champions-league"));
  assert.deepEqual(search(g, "  "), []);
  assert.deepEqual(search(g, "zzzz"), []);
});

const linked = makeGraph(placed, loadEdges(loadNodes()));
test("a club shows its league, its cup and Europe at once", () => {
  const v = viewOf(linked, "club:arsenal");
  for (const id of ["league:eng-1", "comp:fa-cup", "comp:uefa-champions-league", "club:tottenham"]) assert.ok(v.visible.has(id), id);
  assert.ok(v.frame.includes("comp:uefa-champions-league"));
});
test("the World Cup is not buried under 211 arcs", () => assert.ok(viewOf(linked, "comp:fifa-world-cup").arcs.length < 20));
test("every story step shows its cast and nothing but its cast's arcs", () => {
  for (const s of loadStories()) for (const step of s.steps) {
    const v = viewOf(linked, step.focus, step);
    for (const id of step.highlight) assert.ok(v.visible.has(id), id);
    if (step.highlight.length && s.id !== "club-versus-country") assert.ok(v.arcs.length || step.highlight.some((h) => linked.byId.get(h)!.parent === step.focus || linked.byId.get(step.focus)!.parent === h), `${s.id}: ${step.text.slice(0, 40)}`);
  }
});
test("broken links and stale years are caught", () => {
  const bad = { type: "feeds", from: "comp:x", to: "comp:fa-cup", label: "x", asOf: "2026-12-23", source: "https://a.b" } as const;
  assert.equal(validateLinks(loadNodes(), [bad], [{ id: "s", title: "", blurb: "", steps: [{ title: "", scene: "", text: "In 2020", focus: "club:nope", highlight: [] }] }]).length, 3);
});
test("every club has a museum with a tour through real facts", () => {
  for (const c of g.nodes.filter((n) => n.kind === "club")) {
    const { stops } = tour(g, c.id), rooms = [...new Set(stops.map((s) => s.room))];
    assert.equal(rooms[0], "Backstory", c.id); assert.equal(rooms.at(-1), "Connections", c.id);
    for (const s of stops) {
      assert.ok(s.title && s.text && !/undefined|null|NaN/.test(s.title + s.text), `${c.id}: ${s.title} / ${s.text}`);
      for (const v of s.visit ?? []) assert.ok(g.byId.has(v) && v !== c.id, `${c.id} leads to ${v}`);
    }
  }
  const [a, b] = ["club:arsenal", "club:tottenham"].map((id) => tour(g, id).stops.find((s) => s.exhibit.kind === "duel" && s.exhibit.wins)!.exhibit as { wins: number[] });
  assert.deepEqual(a.wins, b.wins.toReversed(), "both museums tell the same record, each from its own side");
});
test("one trophy of each kind, and no photograph of a trophy that looked different then", () => {
  assert.deepEqual(cups(["League 1931", "FA Cup 1930", "League 1933"]), [{ name: "League", note: "1931, 1933", metal: "#F0B838", photo: undefined }, { name: "FA Cup", note: "1930", metal: "#D49A66", photo: "fa-cup" }]);
  assert.equal(cups(["European Cup 1960"])[0].photo, undefined); assert.equal(cups(["European Cup 1968"])[0].photo, "ucl"); assert.deepEqual(cups([]), []);
});
