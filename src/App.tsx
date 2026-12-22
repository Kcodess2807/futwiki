import { useEffect, useRef } from "react";
import { confedOf, trail, visibleSet, type PlacedNode } from "./nav";
import { Scene } from "./scene/Scene";
import { ACCENT, CHALK, graph, select, useAtlas } from "./store";
import type { Fact, Id, Known } from "./types";

const accentOf = (id: Id) => { const c = confedOf(graph, id); return c ? ACCENT[c] : CHALK; };
const day = (iso: string) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

function Breadcrumb({ selected }: { selected: Id | null }) {
  const path = trail(graph, selected);
  return (
    <nav className="trail" aria-label="Where you are">
      <ol>
        <li>{selected ? <button onClick={() => select(null)}>World</button> : <span aria-current="page">World</span>}</li>
        {path.map((n) => (
          <li key={n.id}>{n.id === selected ? <span aria-current="page">{n.name}</span> : <button onClick={() => select(n.id)}>{n.name}</button>}</li>
        ))}
      </ol>
    </nav>
  );
}

/** "UEFA Champions League" reads "Champions League" beside UEFA. */
const shortName = (n: PlacedNode) => {
  const p = n.parent && graph.byId.get(n.parent)!.name;
  return p && n.name.startsWith(p + " ") ? n.name.slice(p.length + 1) : n.name;
};

function Labels({ selected }: { selected: Id | null }) {
  return (
    <div className="labels">
      {[...visibleSet(graph, selected)].map(([id, role]) => (
        <button key={id} id={`label-${id}`} className={`label ${role}`} style={{ color: accentOf(id) }} onClick={() => select(id)}
          onPointerEnter={() => useAtlas.setState({ hovered: id })} onPointerLeave={() => useAtlas.setState({ hovered: null })}>
          {shortName(graph.byId.get(id)!)}
        </button>
      ))}
    </div>
  );
}

type Row = [string, Known<unknown>, ((v: any) => string)?];
function rowsFor(n: PlacedNode): Row[] {
  switch (n.kind) {
    case "body": return [["Members", n.members], ["Founded", n.founded]];
    case "confederation": return [["Members", n.members], ["Of those, in FIFA", n.fifaMembers]];
    case "competition": return [
      ...(n.state === "announced" ? [] : [["Current holder", n.holder, (h) => `${h.name} (${h.edition})`] as Row]),
      ["How it works", n.format], ["How teams qualify", n.howToQualify], ["How often", n.frequency],
      [n.entrants === "clubs" ? "Clubs" : "Teams", n.fieldSize], [n.state === "announced" ? "Announced" : "Started", n.founded],
    ];
    case "association": return [["Top division", n.topDivision]];
    case "club": return [["City", n.city], ["Founded", n.founded]];
  }
}

const Checked = ({ f, of }: { f: Fact<unknown>; of: string }) => (
  <p className="source">
    Checked {day(f.asOf)}, <a href={f.source} target="_blank" rel="noreferrer">{new URL(f.source).hostname.replace(/^(en|www|inside)\./, "")}<span className="sr">, source for {of}</span></a>
  </p>
);

function Facts({ node }: { node: PlacedNode }) {
  const rows = rowsFor(node);
  // Most cards draw on one page: say so once. Rows from elsewhere name their own source.
  const known = rows.map((r) => r[1]).filter((f) => f !== null);
  const key = (f: Fact<unknown>) => f.source + f.asOf;
  const main = known.toSorted((a, b) => known.filter((f) => key(f) === key(b)).length - known.filter((f) => key(f) === key(a)).length)[0];
  return (
    <>
      <dl>{rows.map(([label, fact, show]) => <FactRow key={label} label={label} fact={fact} show={show} own={!!fact && key(fact) !== key(main)} />)}</dl>
      {main && <Checked f={main} of={node.name} />}
    </>
  );
}

function FactRow({ label, fact, show = String, own }: { label: string; fact: Known<unknown>; show?: (v: any) => string; own: boolean }) {
  const f = fact as Fact<unknown> | null;
  return (
    <div className="fact">
      <dt>{label}</dt>
      <dd>
        {f ? show(f.value) : <span className="unknown">Not verified yet</span>}
        {f?.note && <p className="note">{f.note}</p>}
        {f && own && <Checked f={f} of={label} />}
      </dd>
    </div>
  );
}

function Links({ title, nodes }: { title: string; nodes: PlacedNode[] }) {
  if (!nodes.length) return null;
  return (
    <section>
      <h3>{title}</h3>
      <ul className="links">
        {nodes.map((n) => <li key={n.id}><button onClick={() => select(n.id)} style={{ "--accent": accentOf(n.id) } as React.CSSProperties}>{n.name}</button></li>)}
      </ul>
    </section>
  );
}

function Card({ node }: { node: PlacedNode }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => { ref.current?.scrollTo(0, 0); }, [node.id]);
  const kids = graph.children.get(node.id) ?? [];
  const comps = kids.filter((k) => k.kind === "competition");
  const parent = node.parent ? graph.byId.get(node.parent) : undefined;
  return (
    <aside className="card" ref={ref} aria-label={node.name} style={{ "--accent": accentOf(node.id) } as React.CSSProperties}>
      <button className="close" onClick={() => select(node.parent)} aria-label={parent ? `Close and go up to ${parent.name}` : "Close and go back to the world"}>
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
      </button>
      <h2>{node.name}</h2>
      <p className="summary">{node.summary}</p>
      <Facts node={node} />
      <Links title="Confederations" nodes={kids.filter((k) => k.kind === "confederation")} />
      <Links title="For national teams" nodes={comps.filter((c) => c.kind === "competition" && c.entrants === "national-teams")} />
      <Links title="For clubs" nodes={comps.filter((c) => c.kind === "competition" && c.entrants === "clubs")} />
      {parent && <Links title={node.kind === "competition" ? "Organised by" : "Part of"} nodes={[parent]} />}
    </aside>
  );
}

export function App() {
  const selected = useAtlas((s) => s.selected);
  const node = selected ? graph.byId.get(selected) : undefined;
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") select(null); };
    addEventListener("keydown", esc);
    return () => removeEventListener("keydown", esc);
  }, []);
  useEffect(() => { document.title = node ? `${node.name}, Football Atlas` : "Football Atlas"; }, [node]);
  return (
    <main>
      <Scene />
      <Labels selected={selected} />
      <Breadcrumb selected={selected} />
      {node ? <Card key={node.id} node={node} /> : (
        <header className="intro">
          <h1>Football Atlas</h1>
          <p>See how world football fits together, from the people who run it down to the clubs on the grass.</p>
          <button className="go" onClick={() => select("body:fifa")}>Start at the top with FIFA</button>
        </header>
      )}
    </main>
  );
}
