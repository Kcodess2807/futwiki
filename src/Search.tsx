import { useRef, useState } from "react";
import { search, trail } from "./nav";
import { graph, select } from "./store";

/** Type a name, pick it, fly there. Accents do not matter. */
export function Search() {
  const [q, setQ] = useState(""), box = useRef<HTMLDivElement>(null), found = search(graph, q);
  const close = () => { setQ(""); (document.activeElement as HTMLElement | null)?.blur(); };
  const move = (e: React.KeyboardEvent, by: number) => {
    const stops = [...box.current!.querySelectorAll<HTMLElement>("input, .results button")], i = stops.indexOf(document.activeElement as HTMLElement);
    e.preventDefault(); stops[Math.max(0, Math.min(stops.length - 1, i + by))].focus();
  };
  return (
    <div className="search" ref={box} role="search"
      onBlur={(e) => { if (!box.current?.contains(e.relatedTarget)) setQ(""); }}
      onKeyDown={(e) => {
        if (e.key === "ArrowDown") move(e, 1);
        if (e.key === "ArrowUp") move(e, -1);
        if (e.key === "Escape") { e.stopPropagation(); close(); }
      }}>
      <svg viewBox="0 0 18 18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="7.5" cy="7.5" r="5.5" /><path d="M12 12l4.5 4.5" /></svg>
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a club or country" aria-label="Find a club, country or competition"
        onKeyDown={(e) => { if (e.key === "Enter" && found[0]) { select(found[0].id); close(); } }} />
      {q.trim() && (
        <div className="results">
          {found.map((n) => <button key={n.id} onClick={() => { select(n.id); close(); }}>{n.name}<small>{trail(graph, n.parent).at(-1)?.name ?? "World"}</small></button>)}
          {!found.length && <p role="status">Nothing called “{q.trim()}” in the atlas. Try a shorter name.</p>}
        </div>
      )}
    </div>
  );
}
