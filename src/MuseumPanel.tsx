// A club's museum: the building in 3D, and the guide's words about whatever the visitor stands in front of.
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { cups, describe, tour, type Room } from "./museum";
import { graph, openMuseum, select, useAtlas } from "./store";
import { Credits } from "./stage/Flight";
import { GLORY } from "./grounds";

const Gallery = lazy(() => import("./stage/Gallery"));

export default function MuseumPanel() {
  const id = useAtlas((s) => s.selected)!, asked = useAtlas((s) => s.museum)!, list = useAtlas((s) => s.list);
  const { stops, written } = useMemo(() => tour(graph, id), [id]), club = graph.byId.get(id)!;
  const goal = Math.min(asked, stops.length - 1), walk = !list, [seen, setSeen] = useState<number | null>(goal), [held, setHeld] = useState<{ name: string; note: string } | null>(null), [calls, setCalls] = useState(0);
  useEffect(() => setSeen(goal), [goal, calls]);
  const step = walk ? seen ?? goal : goal, lost = walk && seen === null, now = stops[step], last = step === stops.length - 1, e = now.exhibit;
  const rooms = [...new Set(stops.map((s) => s.room))] as Room[], go = useRef((_: number) => {});
  go.current = (d) => { if (stops[step + d]) { openMuseum(id, step + d); setCalls((n) => n + 1); } };
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if ((e.target as Element).closest("input")) return; const d = { ArrowRight: 1, ArrowDown: 1, PageDown: 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1 }[e.key]; if (d) { e.preventDefault(); go.current(d); } };
    addEventListener("keydown", key); return () => removeEventListener("keydown", key);
  }, []);
  const shown = e.kind === "duel" ? [id, e.other] : e.kind === "shirts" ? e.ids : e.kind === "shirt" ? [id] : [], trophies = e.kind === "cups" ? cups(e.cups) : e.kind === "season" ? cups(e.names, true) : [];
  return (
    <section className={list ? "museum flat" : "journey museum walk"} aria-label={`Museum of ${club.name}`}>
      {!list && <Suspense fallback={null}><Gallery stops={stops} step={goal} calls={calls} club={id} onSee={setSeen} onHold={setHeld} /></Suspense>}
      <div className="head">
        <h2 className="sr">{club.name} museum</h2>
        <nav className="rooms" aria-label="Rooms">{rooms.map((r) => <button key={r} aria-current={r === now.room ? "true" : undefined} onClick={() => { openMuseum(id, stops.findIndex((s) => s.room === r)); setCalls((n) => n + 1); }}>{r}</button>)}</nav>
      </div>
      <div className="says">
        {walk && (held || lost) ? <div key={held?.name ?? "lost"}>{held ? <><h3 className="title">{held.name}</h3><p>{held.note}</p><p className="small">Drag to turn it. Click beside it to put it back.</p></> : <p className="small">Drag to look around. Click the floor to walk, or anything you like to see it close.</p>}</div> : <div aria-live="polite" key={step}>
          <h3 className={walk && !(now.photo && GLORY[now.photo]) && (e.kind === "cups" || e.kind === "season" || (e.kind === "shirt" && step > 0)) ? "sr" : "title"}>{now.title}</h3><p>{now.text}</p>
          {walk && step === 0 && <p className="small">Drag to look around. Click the floor to walk, or anything you like to see it close.</p>}
          {now.note && <p className="small">{now.note}</p>}
          {!written && step === 0 && <p className="small">This is a short tour, made from the club's facts. Its full story is not written yet.</p>}
          <p className={e.kind === "cups" || list ? "small tally" : "sr"}>{describe(e, club.name, (i) => graph.byId.get(i)?.name ?? i)}</p>
        </div>}
        {now.visit && !held && !lost && <ul className="links">{now.visit.map((v) => <li key={v}><button onClick={() => openMuseum(v)}>{graph.byId.get(v)!.name} museum</button></li>)}</ul>}
        <div className="controls">
          <button onClick={() => go.current(-1)} disabled={step === 0}>Back</button>
          {last ? <button className="next" onClick={() => select(id)}>Leave the museum</button> : <button className="next" onClick={() => go.current(1)}>Next</button>}
          <span>{step + 1} of {stops.length}</span>
        </div>
      </div>
      <Credits photos={trophies.flatMap((c) => c.photo ?? [])} grounds={shown} glory={now.photo} earth={false} facts={now.source && now.asOf ? [["This exhibit", { source: now.source, asOf: now.asOf }]] : []} />
    </section>
  );
}
