// One camera flying through a row of scenes. The wheel, a finger, the arrow keys and buttons all move it one scene at a time.
import { useEffect, useRef, type ReactNode } from "react";
import photos from "../../data/photos.json";
import { GLORY, GROUNDS } from "../grounds";
import { graph } from "../store";
import { pos } from "./stages";
import World, { SCENES } from "./World";

const day = (iso: string) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export function Credits({ photos: ids, grounds = [], glory, earth = true, facts = [] }: { photos: string[]; grounds?: string[] /* clubs whose ground is in the picture */; glory?: string; earth?: boolean; facts?: [string, { source: string; asOf: string }][] }) {
  return (
    <details className="credits"><summary>Photos and sources</summary>
      <ul>
        {photos.filter((p) => ids.includes(p.id)).map((p) => <li key={p.id}>{p.shows}. Photo by {p.author}, <a href={p.source} target="_blank" rel="noreferrer">{p.licence}</a>. {p.changes}.</li>)}
        {facts.map(([what, f]) => <li key={what}>{what}: <a href={f.source} target="_blank" rel="noreferrer">{new URL(f.source).hostname}</a>, checked {day(f.asOf)}.</li>)}
        {grounds.map((id) => { const g = GROUNDS[id]; return g && <li key={id}>The ground of {graph.byId.get(id)!.name}. Photo by {g.author}, <a href={g.source} target="_blank" rel="noreferrer">{g.licence}</a>. Resized, darkened and tinted.</li>; })}
        {glory && GLORY[glory] && <li>{GLORY[glory].shows}. Photo by {GLORY[glory].author}, <a href={GLORY[glory].source} target="_blank" rel="noreferrer">{GLORY[glory].licence}</a>. Resized, cropped and darkened.</li>}
        {earth && <li>Earth by day and by night: NASA, public domain. Places: <a href="https://www.wikidata.org" target="_blank" rel="noreferrer">Wikidata</a>, CC0.</li>}
        <li>An independent guide, not connected with FIFA or any confederation, league, club or player. Names and marks belong to their owners.</li>
      </ul>
    </details>
  );
}

/** `children` are the words of the scene and fade during a flight; `steer` stays put, so a focused button keeps its focus. */
export function Flight({ scenes, at, go, className, children, steer }: { scenes: string[]; at: number; go: (n: number) => void; className: string; children: ReactNode; steer?: ReactNode }) {
  const root = useRef<HTMLDivElement>(null), cover = useRef<HTMLDivElement>(null), backs = useRef<HTMLDivElement>(null), veils = useRef<HTMLDivElement>(null), copy = useRef<HTMLDivElement>(null), first = useRef(true), last = scenes.length - 1;
  const leave = useRef(go); leave.current = go;
  if (first.current) { pos.p = pos.target = pos.at = at; pos.v = 0; first.current = false; }
  useEffect(() => { pos.target = pos.at = at; }, [at]);
  useEffect(() => {
    // Scrolling pushes the camera out of the scene; far enough, and it carries on to the next one by itself.
    // One swipe, however long, is one scene: "spent" holds until the wheel pauses or a new finger lands.
    const el = root.current!; let timer = 0, spent = false, y0 = 0, from = 0;
    const settle = () => { const d = pos.target - pos.at, to = Math.max(0, Math.min(last, pos.at + (Math.abs(d) > 0.13 ? Math.sign(d) : 0))); pos.target = to; if (to !== pos.at) { spent = true; leave.current(to); } };
    const push = (d: number) => { if (spent) return; pos.target = Math.max(pos.at - 0.3, Math.min(pos.at + 0.3, pos.target + d)); pos.target = Math.max(-0.04, Math.min(last + 0.04, pos.target)); if (Math.abs(pos.target - pos.at) >= 0.28) settle(); };
    const wheel = (e: WheelEvent) => { if ((e.target as Element).closest(".credits[open]")) return; e.preventDefault(); if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; push(e.deltaY * (e.deltaMode ? 0.03 : 0.0011)); clearTimeout(timer); timer = window.setTimeout(() => { if (!spent) settle(); spent = false; }, 170); };
    const down = (e: TouchEvent) => { spent = false; y0 = e.touches[0].clientY; from = pos.at; }, move = (e: TouchEvent) => { if ((e.target as Element).closest(".credits[open]")) return; if (pos.at === from) push((y0 - e.touches[0].clientY) * 0.0028 - (pos.target - pos.at)); }, up = () => { if (!spent) settle(); };
    const key = (e: KeyboardEvent) => { if ((e.target as Element).closest("input, .credits")) return; const d = { ArrowDown: 1, PageDown: 1, ArrowRight: 1, ArrowUp: -1, PageUp: -1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); const to = pos.at + d; if (to >= 0 && to <= last) leave.current(to); };
    el.addEventListener("wheel", wheel, { passive: false }); el.addEventListener("touchstart", down, { passive: true }); el.addEventListener("touchmove", move, { passive: true }); el.addEventListener("touchend", up); addEventListener("keydown", key);
    return () => { clearTimeout(timer); el.removeEventListener("wheel", wheel); el.removeEventListener("touchstart", down); el.removeEventListener("touchmove", move); el.removeEventListener("touchend", up); removeEventListener("keydown", key); document.body.style.cursor = ""; };
  }, [last]);
  return (
    <div className={`journey ${className}`} ref={root}>
      <div className="backs" ref={backs}>{scenes.map((s, i) => <div key={i} style={{ background: SCENES[s].back }} />)}</div>
      <World scenes={scenes} cover={cover} backs={backs} veils={veils} copy={copy} />
      <div className="veils" ref={veils}>{scenes.map((s, i) => <div key={i} className={`v-${s}${SCENES[s].word ? " lone" : ""}`} style={{ "--t": SCENES[s].tint } as React.CSSProperties} />)}</div>
      <div className="cover" ref={cover} />
      <div className="copy" ref={copy}><div key={at}>{children}</div></div>
      {steer}
    </div>
  );
}
