import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { makeGraph } from "../src/nav.ts";
import { championOf, routeOf, above, apart, into, nearLon, viewAt } from "../src/planet/views.ts";
import { km } from "./pull-places.ts";

const { nodes, edges } = JSON.parse(readFileSync(new URL("../src/generated/graph.json", import.meta.url), "utf8")), g = makeGraph(nodes, edges);

test("every place in the atlas is somewhere on the planet, with something lit in view", () => {
  for (const n of g.nodes) {
    const v = viewAt(g, n.id);
    assert.ok([...v.aim, v.dist, v.back].every(Number.isFinite), n.id);
    assert.ok(v.lit.length > 0 && v.lit.every((l) => l.at), `${n.id} lights nothing`);
    assert.ok(v.dist >= 0.5 && v.dist <= 23.5 && Math.abs(v.aim[1] - v.back) < 85, `${n.id} is out of reach`);
    if (n.kind === "club" || (n.kind === "association" && n.depth === "listed")) assert.equal(v.lit[0].id, n.id);
  }
});
test("London is in England and the four home nations stand apart", () => {
  const at = (id: string) => g.byId.get(id)!.at!;
  assert.ok(km(at("club:arsenal"), [-0.12, 51.51]) < 12);
  assert.ok(km(at("club:botafogo"), [-43.2, -22.9]) < 40); // Wikidata's ground for them is a namesake 1,500 km away
  assert.equal(new Set(["eng", "sco", "wal", "nir"].map((c) => at(`assoc:${c}`).join())).size, 4);
});
test("the planet turns the short way", () => {
  assert.equal(nearLon(-170, 175), 190); assert.equal(nearLon(20, 15), 20); assert.ok(Math.abs(apart([179, 0], [-179, 0]) - 2) < 1e-6);
});
test("out goes up one level, in goes down one", () => {
  assert.equal(above(g, "club:arsenal"), "league:eng-1"); assert.equal(above(g, "conf:uefa"), null); assert.equal(above(g, null), null);
  const jpn = g.byId.get("assoc:jpn")!; assert.equal(into(null, jpn, g), "conf:afc"); assert.equal(into("conf:afc", jpn, g), "assoc:jpn");
});

test("the ball is only passed between places in view, and a country's champion plays in that country's top league", () => {
  const all = () => true;
  for (const id of [null, "conf:uefa", "assoc:esp", "comp:uefa-champions-league"]) {
    const v = viewAt(g, id), stops = routeOf(g, v, all);
    assert.ok(stops.length > 1 && new Set(stops).size === stops.length, `${id} has nobody to pass to`);
    assert.ok(stops.every((s) => v.lit.some((n) => n.id === s)), `${id} passes out of view`);
  }
  assert.deepEqual(routeOf(g, viewAt(g, "assoc:esp"), () => false), []);
  const c = championOf(g, "assoc:esp")!; assert.equal(c.league.kind === "competition" && c.league.country, "assoc:esp"); assert.equal(c.club.id, c.held.value.node);
});
