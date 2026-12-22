import { create } from "zustand";
import raw from "./generated/graph.json";
import { makeGraph, type PlacedNode } from "./nav";
import type { Confed, Id } from "./types";

export const graph = makeGraph(raw as unknown as PlacedNode[]);

export const ACCENT: Record<Confed, string> = {
  uefa: "#7FB2FF", conmebol: "#FFD34D", concacaf: "#FF8066", caf: "#58D68D", afc: "#D9A1FF", ofc: "#6FE3F2",
};
export const CHALK = "#EEF3EC";

const fromHash = (): Id | null => {
  const m = /^#\/node\/(.+)$/.exec(location.hash);
  const id = m && decodeURIComponent(m[1]);
  return id && graph.byId.has(id) ? id : null;
};

interface State { selected: Id | null; hovered: Id | null }
export const useAtlas = create<State>(() => ({ selected: fromHash(), hovered: null }));

/** The URL is the source of truth, so back, forward and shared links all work. */
export const select = (id: Id | null) => { location.hash = id ? `/node/${id}` : "/"; };
addEventListener("hashchange", () => useAtlas.setState({ selected: fromHash(), hovered: null }));
