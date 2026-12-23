// A club's museum: the hall in 3D, and the guide's words standing on its floor.
import { lazy, Suspense, useEffect, useMemo, useRef } from "react";
import { cups, describe, tour, type Room } from "./museum";
import { graph, openMuseum, select, useAtlas } from "./store";
import { Credits } from "./stage/Flight";

const Hall = lazy(() => import("./stage/Hall"));

export default function MuseumPanel() {
  const id = useAtlas((s) => s.selected)!, asked = useAtlas((s) => s.museum)!, list = useAtlas((s) => s.list), root = useRef<HTMLElement>(null);
  const { stops, written } = useMemo(() => tour(graph, id), [id]), club = graph.byId.get(id)!;
  const step = Math.min(asked, stops.length - 1), now = stops[step], last = step === stops.length - 1, e = now.exhibit;
  const rooms = [...new Set(stops.map((s) => s.room))] as Room[], go = useRef((_: number) => {});
  go.current = (d) => { if (stops[step + d]) openMuseum(id, step + d); };
  useEffect(() => {
    const el = root.current!; let spent = false, timer = 0, x = 0, y = 0;
    const inList = (t: EventTarget | null) => !!(t as Element).closest(".credits[open], .rooms, .links");
    const key = (e: KeyboardEvent) => { if ((e.target as Element).closest("input")) return; const d = { ArrowRight: 1, ArrowDown: 1, PageDown: 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1 }[e.key]; if (d) { e.preventDefault(); go.current(d); } };
    // One push of the wheel, or one swipe, is one station.
    const wheel = (e: WheelEvent) => { if (inList(e.target)) return; e.preventDefault(); if (!spent && Math.abs(e.deltaY) > 3) { spent = true; go.current(Math.sign(e.deltaY)); } clearTimeout(timer); timer = window.setTimeout(() => { spent = false; }, 170); };
    const down = (e: TouchEvent) => { x = e.touches[0].clientX; y = e.touches[0].clientY; }, up = (e: TouchEvent) => { if (inList(e.target)) return; const dx = x - e.changedTouches[0].clientX, dy = y - e.changedTouches[0].clientY, d = Math.abs(dx) > Math.abs(dy) ? dx : dy; if (Math.abs(d) > 45) go.current(Math.sign(d)); };
    addEventListener("keydown", key); if (!list) { el.addEventListener("wheel", wheel, { passive: false }); el.addEventListener("touchstart", down, { passive: true }); el.addEventListener("touchend", up); }
    return () => { clearTimeout(timer); removeEventListener("keydown", key); el.removeEventListener("wheel", wheel); el.removeEventListener("touchstart", down); el.removeEventListener("touchend", up); };
  }, [list]);
  const shown = e.kind === "duel" ? [id, e.other] : e.kind === "shirts" ? e.ids : e.kind === "shirt" ? [id] : [], trophies = e.kind === "cups" ? cups(e.cups) : e.kind === "season" ? cups(e.names, true) : [];
  return (
    <section className={list ? "museum flat" : "journey museum"} ref={root} aria-label={`Museum of ${club.name}`}>
      {!list && <Suspense fallback={null}><Hall stops={stops} step={step} club={id} /></Suspense>}
      <div className="head">
        <h2 className="sr">{club.name} museum</h2>
        <nav className="rooms" aria-label="Rooms">{rooms.map((r) => <button key={r} aria-current={r === now.room ? "true" : undefined} onClick={() => openMuseum(id, stops.findIndex((s) => s.room === r))}>{r}</button>)}</nav>
      </div>
      <div className="says">
        <div aria-live="polite" key={step}>
          <h3 className="title">{now.title}</h3><p>{now.text}</p>
          {now.note && <p className="small">{now.note}</p>}
          {!written && step === 0 && <p className="small">This is a short tour, made from the club's facts. Its full story is not written yet.</p>}
          <p className={e.kind === "cups" || list ? "small tally" : "sr"}>{describe(e, club.name, (i) => graph.byId.get(i)?.name ?? i)}</p>
        </div>
        {now.visit && <ul className="links">{now.visit.map((v) => <li key={v}><button onClick={() => openMuseum(v)}>{graph.byId.get(v)!.name} museum</button></li>)}</ul>}
        <div className="controls">
          <button onClick={() => openMuseum(id, step - 1)} disabled={step === 0}>Back</button>
          {last ? <button className="next" onClick={() => select(id)}>Leave the museum</button> : <button className="next" onClick={() => openMuseum(id, step + 1)}>Next</button>}
          <span>{step + 1} of {stops.length}</span>
        </div>
      </div>
      <Credits photos={trophies.flatMap((c) => c.photo ?? [])} grounds={shown} glory={now.photo} earth={false} facts={now.source && now.asOf ? [["This exhibit", { source: now.source, asOf: now.asOf }]] : []} />
    </section>
  );
}
