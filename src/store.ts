import { useMemo } from "react";
import { create } from "zustand";
import storyData from "../data/stories.json";
import raw from "./generated/graph.json";
import { makeGraph, viewOf, type PlacedNode } from "./nav";
import type { Confed, Edge, Id, Story } from "./types";

const { nodes, edges } = raw as unknown as { nodes: PlacedNode[]; edges: Edge[] };
export const graph = makeGraph(nodes, edges);
export const stories = storyData as Story[];

export const ACCENT: Record<Confed, string> = {
  uefa: "#7FB2FF", conmebol: "#FFD34D", concacaf: "#FF8066", caf: "#58D68D", afc: "#D9A1FF", ofc: "#6FE3F2",
};
export const CHALK = "#EEF3EC";
const LIGHT = "#FFE9B8";
export const ARC: Record<Edge["type"], string> = {
  "qualifies-for": LIGHT, feeds: LIGHT, represents: LIGHT, "plays-in": CHALK, "promotes-to": "#8CF0B4", "relegates-to": "#FF9A86", "rival-of": "#FF6B5E",
};

interface State { selected: Id | null; hovered: Id | null; story: { id: string; step: number } | null; museum: number | null /* the stop on the tour, when inside the selected club's museum */; learn: string | null; list: boolean /* the plain list instead of 3D */; facts: boolean /* the full card beside the planet */ }

const fromHash = (): Omit<State, "hovered" | "list" | "facts"> => {
  const [, kind, id, n] = decodeURIComponent(location.hash).split("/");
  if (kind === "learn") return { selected: null, story: null, museum: null, learn: id || "match" };
  if (kind === "story") {
    const story = stories.find((s) => s.id === id), step = Math.max(0, Math.min((Number(n) || 1) - 1, (story?.steps.length ?? 1) - 1));
    if (story) return { selected: story.steps[step].focus, story: { id, step }, museum: null, learn: null };
  }
  if (kind === "museum" && graph.byId.get(id)?.kind === "club") return { selected: id, story: null, museum: Math.max(0, Math.floor(Number(n) || 1) - 1), learn: null };
  return { selected: kind === "node" && graph.byId.has(id) ? id : null, story: null, museum: null, learn: null };
};

/** Without WebGL there is no 3D view, so the atlas opens as a list. */
export const has3D = (() => { try { return !!document.createElement("canvas").getContext("webgl2"); } catch { return false; } })();
export const useAtlas = create<State>(() => ({ ...fromHash(), hovered: null, list: !has3D, facts: false }));
export const openLearn = (id = "match") => { location.hash = `/learn/${id}`; };

/** The URL is the source of truth, so back, forward and shared links all work. */
export const select = (id: Id | null) => { location.hash = id ? `/node/${id}` : "/"; };
export const openStory = (id: string, step = 0) => { location.hash = `/story/${id}/${step + 1}`; };
export const openMuseum = (id: Id, step = 0) => { location.hash = `/museum/${id}/${step + 1}`; };
addEventListener("hashchange", () => useAtlas.setState({ ...fromHash(), hovered: null }));

export function useView() {
  const selected = useAtlas((s) => s.selected), story = useAtlas((s) => s.story);
  return useMemo(() => viewOf(graph, selected, story ? stories.find((s) => s.id === story.id)!.steps[story.step] : undefined), [selected, story]);
}
