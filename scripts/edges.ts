// The arcs: those written in data/edges.json, plus those that follow from facts already on a node.
import { existsSync, readFileSync } from "node:fs";
import type { AtlasNode, Competition, Confed, Edge, Fact, Id, Story } from "../src/types.ts";

const read = (f: string) => {
  const url = new URL(`../data/${f}.json`, import.meta.url);
  return existsSync(url) ? JSON.parse(readFileSync(url, "utf8")) : [];
};
export const loadStories = (): Story[] => read("stories");

const CONTINENTAL: Record<Confed, Id> = {
  uefa: "comp:uefa-euro", conmebol: "comp:copa-america", concacaf: "comp:gold-cup", caf: "comp:afcon", afc: "comp:asian-cup", ofc: "comp:ofc-nations-cup",
};

export function loadEdges(nodes: AtlasNode[]): Edge[] {
  const edges: Edge[] = read("edges");
  const pairs = new Set<string>();
  const derive = (type: Edge["type"], from: Id, to: Id, label: string, f: Fact<unknown>) =>
    edges.push({ type, from, to, label, asOf: f.asOf, source: f.source, derived: true });
  const domestic = nodes.filter((n): n is Competition => n.kind === "competition" && n.scope === "domestic");

  for (const n of nodes) {
    if (n.kind === "club") {
      // MLS clubs do not all enter the Open Cup, and the Canadian ones cannot, so no arc is drawn there.
      const league = domestic.find((c) => c.id === n.parent);
      if (league?.format) derive("plays-in", n.id, league.id, "The league, all season long", league.format);
      const cup = domestic.find((c) => c.form === "cup" && c.country === n.leagueCountry && c.country !== "assoc:usa");
      if (cup?.howToQualify) derive("plays-in", n.id, cup.id, "Enters every season", cup.howToQualify);
      const other = n.rival?.value.node, pair = [n.id, other].sort().join();
      if (n.rival && other && !pairs.has(pair)) { pairs.add(pair); derive("rival-of", n.id, other, "Rivals", n.rival); }
    }
    if (n.kind === "association" && !n.restriction) {
      for (const to of ["comp:fifa-world-cup", CONTINENTAL[n.confederation]]) {
        const comp = nodes.find((c) => c.id === to);
        if (comp?.kind === "competition" && comp.howToQualify) derive("represents", n.id, to, "Its national team tries to qualify", comp.howToQualify);
      }
    }
    if (n.kind !== "competition" || n.scope !== "domestic" || n.form !== "league") continue;
    for (const s of n.continentalSlots?.value ?? []) derive("qualifies-for", n.id, s.comp, `${s.places} ${s.places === 1 ? "place" : "places"}`, n.continentalSlots!);
    const below = domestic.find((c) => c.country === n.country && c.form === "league" && c.tier === (n.tier ?? 0) + 1);
    if (below?.movement && n.movement && n.id !== "league:usa-1") {
      derive("relegates-to", n.id, below.id, n.movement.value.down, n.movement);
      derive("promotes-to", below.id, n.id, below.movement.value.up, below.movement);
    }
  }
  return edges;
}
