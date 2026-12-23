// The journey: four scenes in a row. Scrolling moves one number, pos.p, from 0 (the world) to 3 (one club); everything on screen follows from it.
import { graph, select, useAtlas } from "../store";
import type { Id } from "../types";

export const STAGES: { id: Id | null; back: string; cover: string }[] = [
  { id: null, back: "radial-gradient(ellipse 62% 78% at 50% 42%, #14915d, #07573a 48%, #03281c)", cover: "#0a0f3c" },
  { id: "conf:uefa", back: "#02030e", cover: "#1c0224" },
  { id: "league:eng-1", back: "#1c0224", cover: "#d3202a" },
  { id: "club:arsenal", back: "radial-gradient(ellipse 60% 90% at 62% 40%, #f0323d, #d3202a 46%, #8d0c15)", cover: "#d3202a" },
];
export const pos = { p: 0, target: 0, v: 0 };
/** Moves p towards its target like a heavy camera on rails: slow start, slow stop, never past the end. */
export const glide = (dt: number, time = 0.5) => {
  const w = 2 / time, x = w * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x), d = pos.p - pos.target, t = (pos.v + w * d) * dt;
  pos.v = (pos.v - w * t) * e; pos.p = pos.target + (d + t) * e;
  if (Math.abs(pos.p - pos.target) < 0.0004 && Math.abs(pos.v) < 0.002) { pos.p = pos.target; pos.v = 0; }
};
export const stageOf = (id: Id | null) => STAGES.findIndex((s) => s.id === id);

/** Opens a place. What has no scene of its own yet opens in the list. */
export const open = (id: Id | null) => { if (stageOf(id) < 0) useAtlas.setState({ list: true }); select(id); };

/** Where the camera is between two scenes: which one is showing, how far out of it (0 to 1), and in which direction. */
export const between = (p: number) => { const i = Math.round(p), d = p - i; return { i, out: Math.min(1, Math.abs(d) * 2), dir: Math.sign(d) }; };
/** The colour that hides the cut is full just around the half-way point. */
export const coverAt = (out: number) => { const t = Math.max(0, Math.min(1, (out - 0.55) / 0.37)); return t * t * (3 - 2 * t); };

export const fact = <T,>(id: Id, key: string) => (graph.byId.get(id) as unknown as Record<string, { value: T; asOf: string; source: string }>)[key];
