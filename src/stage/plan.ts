// The floor plan of a club's museum: four rooms in a row, and where every stop of the tour hangs. Pure rules, no drawing.
import type { Stop, Room } from "../museum.ts";

/** Metres. The visitor starts at z = 0 and walks towards smaller z. */
export const WIDE = 14, HIGH = 5.4, DOOR = 4.4, LINTEL = 3.7, BAY = 7.6;
export interface Hall { room: Room; from: number; to: number }
export interface Bay { room: number; side: -1 | 1; z: number; stops: number[] /* rival stories share one bay */ }
export interface Plan { halls: Hall[]; bays: Bay[]; bayOf: number[] }

export function planOf(stops: Stop[]): Plan {
  const halls: Hall[] = [], bays: Bay[] = [], bayOf: number[] = []; let z = 0;
  for (const room of [...new Set(stops.map((s) => s.room))]) {
    const r = halls.length, mine = stops.flatMap((s, i) => (s.room === room ? [i] : [])), groups: number[][] = [];
    for (const i of mine) { const e = stops[i].exhibit, twin = e.kind === "duel" && groups.find((g) => { const o = stops[g[0]].exhibit; return o.kind === "duel" && o.other === e.other; }); if (twin) twin.push(i); else groups.push([i]); }
    // The goal takes the right wall of the first room, the league titles the far end of the second.
    const oneSide = room === "Backstory", rows = oneSide ? groups.length : Math.ceil(groups.length / 2), deep = Math.max(oneSide ? 17.6 : 11, rows * BAY + (room === "Glory days" ? 5 : 2.4));
    groups.forEach((g, k) => { const row = oneSide ? k : k >> 1; bays.push({ room: r, side: oneSide || k % 2 === 0 ? -1 : 1, z: z - 1.2 - BAY * (row + 0.5), stops: g }); for (const i of g) bayOf[i] = bays.length - 1; });
    halls.push({ room, from: z, to: z - deep }); z -= deep;
  }
  return { halls, bays, bayOf };
}

/** Keeps the visitor inside: in a room, or in the doorway between two. */
export function inside({ halls }: Plan, x: number, z: number, near = 0.7): [number, number] {
  const first = halls[0].from - near, last = halls.at(-1)!.to + near; z = Math.min(first, Math.max(last, z));
  const door = halls.slice(1).some((h) => Math.abs(z - h.from) < near), half = door ? DOOR / 2 - near : WIDE / 2 - near;
  return [Math.min(half, Math.max(-half, x)), z];
}
export const roomAt = ({ halls }: Plan, z: number) => Math.max(0, halls.findIndex((h) => z > h.to));
/** The way from one place to another: straight in a room, through the middle of every door on the way otherwise. */
export function wayTo(p: Plan, from: [number, number], to: [number, number]): [number, number][] {
  const a = roomAt(p, from[1]), b = roomAt(p, to[1]), way: [number, number][] = [];
  for (let r = a; r !== b; r += Math.sign(b - a)) way.push([0, b > a ? p.halls[r].to : p.halls[r].from]);
  return [...way, to];
}
