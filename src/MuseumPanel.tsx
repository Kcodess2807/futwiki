// The guide's voice in the museum: which room, a few sentences, where the fact comes from, and the way on.
import { useEffect, useMemo } from "react";
import { Checked } from "./App";
import { Mark } from "./marks";
import { tour, type Room } from "./museum";
import { graph, openMuseum, select, useAtlas } from "./store";

export default function MuseumPanel() {
  const id = useAtlas((s) => s.selected)!, asked = useAtlas((s) => s.museum)!;
  const { stops, written } = useMemo(() => tour(graph, id), [id]), club = graph.byId.get(id)!;
  const step = Math.min(asked, stops.length - 1), now = stops[step], last = step === stops.length - 1;
  const rooms = [...new Set(stops.map((s) => s.room))] as Room[];
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === "ArrowRight" && !last) openMuseum(id, step + 1);
      if (e.key === "ArrowLeft" && step > 0) openMuseum(id, step - 1);
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  });
  const cloth = club.kind === "club" ? club.colours?.value : undefined;
  return (
    <aside className="card story museum" aria-label={`Museum of ${club.name}`} style={{ "--team": cloth?.[0], "--trim": cloth?.[1] ?? cloth?.[0] } as React.CSSProperties}>
      <div className="head">
        <h2>{club.name} museum</h2>
        <button className="close" onClick={() => select(id)} aria-label={`Leave the museum and go back to ${club.name}`}>
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
        </button>
      </div>
      <div className="body">
        <nav className="rooms" aria-label="Rooms">{rooms.map((r) => <button key={r} aria-current={r === now.room ? "true" : undefined} onClick={() => openMuseum(id, stops.findIndex((s) => s.room === r))}>{r}</button>)}</nav>
        <div aria-live="polite"><h3 className="title">{now.title}</h3><p className="step">{now.text}</p></div>
        {now.note && <p className="note">{now.note}</p>}
        {now.source && now.asOf && <Checked f={{ asOf: now.asOf, source: now.source }} of="this exhibit" />}
        {now.visit && <ul className="links">{now.visit.map((v) => <li key={v}><button onClick={() => openMuseum(v)}><Mark node={graph.byId.get(v)!} />{graph.byId.get(v)!.name} museum</button></li>)}</ul>}
        <div className="controls">
          <button onClick={() => openMuseum(id, step - 1)} disabled={step === 0}>Back</button>
          <span>{step + 1} of {stops.length}</span>
          {last ? <button className="next" onClick={() => select(id)}>Leave the museum</button> : <button className="next" onClick={() => openMuseum(id, step + 1)}>Next</button>}
        </div>
        {!written && step === 0 && <p className="note">This is a short tour, made from the club's facts. Its full story is not written yet.</p>}
      </div>
    </aside>
  );
}
