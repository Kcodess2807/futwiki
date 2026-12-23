// The journey: four scenes in a row. Scrolling moves one number, pos.p, from 0 (the world) to 3 (one club); everything on screen follows from it.
import { graph } from "../store";
import type { Id } from "../types";

export const STAGES: { id: Id | null; scene: string }[] = [{ id: null, scene: "globe" }, { id: "conf:uefa", scene: "ucls" }, { id: "league:eng-1", scene: "champs" }, { id: "club:arsenal", scene: "arsenal" }];
/** p is where the camera is, target where it is heading, at the scene the address bar names. */
export const pos = { p: 0, target: 0, at: 0, v: 0 };
/** Moves p towards its target like a heavy camera on rails: slow start, slow stop, never past the end. */
export const glide = (dt: number, time = 0.5) => {
  const w = 2 / time, x = w * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x), d = pos.p - pos.target, t = (pos.v + w * d) * dt;
  pos.v = (pos.v - w * t) * e; pos.p = pos.target + (d + t) * e;
  if (Math.abs(pos.p - pos.target) < 0.0004 && Math.abs(pos.v) < 0.002) { pos.p = pos.target; pos.v = 0; }
};
export const stageOf = (id: Id | null) => STAGES.findIndex((s) => s.id === id);

/** Where the camera is between two scenes: which one is showing, how far out of it (0 to 1), and in which direction. */
export const between = (p: number) => { const i = Math.round(p), d = p - i; return { i, out: Math.min(1, Math.abs(d) * 2), dir: Math.sign(d) }; };
/** The colour that hides the cut is full just around the half-way point. */
export const coverAt = (out: number) => { const t = Math.max(0, Math.min(1, (out - 0.55) / 0.37)); return t * t * (3 - 2 * t); };

export const fact = <T,>(id: Id, key: string) => (graph.byId.get(id) as unknown as Record<string, { value: T; asOf: string; source: string }>)[key];
