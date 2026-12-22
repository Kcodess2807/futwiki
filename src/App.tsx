import { useEffect, useRef } from "react";
import { ink, monogram } from "./club";
import { arcsOf, confedOf, trail, type PlacedNode } from "./nav";
import { Scene } from "./scene/Scene";
import { ACCENT, ARC, CHALK, graph, openStory, select, stories, useAtlas, useView } from "./store";
import { StoryPanel } from "./Story";
import type { Edge, Fact, Id, Known } from "./types";

const accentOf = (id: Id) => { const c = confedOf(graph, id); return c ? ACCENT[c] : CHALK; };
const day = (iso: string) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

function Breadcrumb({ selected }: { selected: Id | null }) {
  const path = trail(graph, selected);
  const ref = useRef<HTMLOListElement>(null);
  useEffect(() => { ref.current?.scrollTo(ref.current.scrollWidth, 0); }, [selected]); // on a narrow screen, keep "here" in view
  return (
    <nav className="trail" aria-label="Where you are">
      <ol ref={ref}>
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

function Labels() {
  const { visible } = useView();
  return (
    <div className="labels">
      {[...visible].map(([id, role]) => (
        <button key={id} id={`label-${id}`} className={`label ${role}`} style={{ color: graph.byId.get(id)!.kind === "club" ? CHALK : accentOf(id) }} onClick={() => select(id)}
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
      ...(n.state === "announced" ? [] : [[n.form === "league" ? "Champion" : "Current holder", n.holder, (h) => `${h.name} (${h.edition})`] as Row]),
      ["How it works", n.format],
      ...(n.movement !== undefined ? [["Going up and down", n.movement, (m) => `${m.up} ${m.down}`] as Row] : []),
      ...(n.continentalSlots !== undefined ? [["Places in continental competitions", n.continentalSlots, (v: { comp: Id; places: number }[]) => v.map((s) => `${shortName(graph.byId.get(s.comp)!)} ${s.places}`).join(", ")] as Row] : []),
      ...(n.reward !== undefined ? [["The winner earns", n.reward] as Row] : []),
      [n.tier ? "How to get in" : "How teams qualify", n.howToQualify], ["How often", n.frequency],
      [n.entrants === "clubs" ? "Clubs" : "Teams", n.fieldSize], [n.state === "announced" ? "Announced" : "Started", n.founded],
    ];
    case "association": return [["Top division", n.topDivision], ...(n.restriction ? [["Restriction", n.restriction] as Row] : [])];
    case "club": return [
      ["League titles", n.titles, (t) => (t ? String(t) : "None yet")],
      ["Stadium", n.stadium, (s) => (s.capacity ? `${s.name}, holds ${s.capacity.toLocaleString("en-GB")}` : s.name)],
      ["City", n.city], ["Founded", n.founded], ...(n.rival?.value.node ? [] : [["Main rival", n.rival, (r) => r.name] as Row]), ["Full name", n.fullName],
      ["Colours", n.colours, () => ""],
    ];
  }
}

export const Checked = ({ f, of, lead = "Checked" }: { f: Pick<Fact<unknown>, "asOf" | "source">; of: string; lead?: string }) => (
  <p className="source">
    {lead} {day(f.asOf)}, <a href={f.source} target="_blank" rel="noreferrer">{new URL(f.source).hostname.replace(/^(en|www|inside)\./, "")}<span className="sr">, source for {of}</span></a>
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
      {main && <Checked f={main} of={node.name} lead={known.some((f) => key(f) !== key(main)) ? "Everything else checked" : "Checked"} />}
    </>
  );
}

function FactRow({ label, fact, show = String, own }: { label: string; fact: Known<unknown>; show?: (v: any) => string; own: boolean }) {
  const f = fact as Fact<unknown> | null;
  return (
    <div className="fact">
      <dt>{label}</dt>
      <dd>
        {f ? label === "Colours" ? <Swatches hexes={f.value as string[]} /> : show(f.value) : <span className="unknown">Not verified yet</span>}
        {f?.note && <p className="note">{f.note}</p>}
        {f && own && <Checked f={f} of={label} />}
      </dd>
    </div>
  );
}

const Swatches = ({ hexes }: { hexes: string[] }) => (
  <span className="swatches">{hexes.map((h) => <i key={h} style={{ background: h }} />)}<span className="sr">{hexes.join(" and ")}</span></span>
);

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

/** One line for several sources: "Checked 23 Dec 2026, wikipedia.org, 2, 3". */
export const Sources = ({ list }: { list: Pick<Fact<unknown>, "asOf" | "source">[] }) => list.length ? (
  <p className="source">
    Checked {day(list[0].asOf)}, sources: {list.slice(0, 6).map((e, i) => <span key={e.source}>{i > 0 && ", "}<a href={e.source} target="_blank" rel="noreferrer">{decodeURIComponent(e.source.split("/").pop()!).replace(/_/g, " ")}</a></span>)}
  </p>
) : null;

/** The arcs in words, so nothing is shown only in 3D. */
function Connections({ node }: { node: PlacedNode }) {
  const arcs = arcsOf(graph, node.id);
  const group = (title: string, list: Edge[]) => {
    if (!list.length) return null;
    const rows = list.map((e) => ({ id: e.from === node.id ? e.to : e.from, label: e.label, type: e.type }));
    const sources = [...new Map(list.map((e) => [e.source, e])).values()];
    return (
      <section key={title}>
        <h3>{title}</h3>
        <ul className="arcs">
          {rows.map((r) => (
            <li key={r.id}>
              <button onClick={() => select(r.id)} style={{ "--accent": ARC[r.type] } as React.CSSProperties}>
                <strong>{graph.byId.get(r.id)!.name}</strong>{r.label !== "Rivals" && <span>{r.label}</span>}
              </button>
            </li>
          ))}
        </ul>
        <Sources list={sources} />
      </section>
    );
  };
  const of = (...t: Edge["type"][]) => arcs.filter((e) => t.includes(e.type));
  const out = (l: Edge[]) => l.filter((e) => e.from === node.id), into = (l: Edge[]) => l.filter((e) => e.to === node.id);
  if (node.kind === "club") return <>{group("Plays in this season", of("plays-in", "qualifies-for"))}{group("Rivals", of("rival-of"))}</>;
  const entries = into(of("qualifies-for", "plays-in")), season = entries.find((e) => e.season)?.season;
  return (
    <>
      {group("National team", of("represents"))}
      {group("Leads to", out(of("qualifies-for", "feeds", "promotes-to", "relegates-to")))}
      {group("Fed by", into(of("feeds", "promotes-to", "relegates-to")))}
      {group(season ? `Clubs in the ${season} edition, from the leagues in this atlas` : "Clubs from the top league", entries)}
    </>
  );
}

function Card({ node }: { node: PlacedNode }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => { ref.current?.scrollTo(0, 0); }, [node.id]);
  const kids = graph.children.get(node.id) ?? [];
  const comps = kids.filter((k) => k.kind === "competition");
  const countries = kids.filter((k) => k.kind === "association").toSorted((a, b) => a.name.localeCompare(b.name));
  const deep = (k: PlacedNode) => k.kind === "association" && k.depth === "full";
  const linked = (id?: Id) => { const n = id ? graph.byId.get(id) : undefined; return n ? [n] : []; };
  const parent = node.parent ? graph.byId.get(node.parent) : undefined;
  return (
    <aside className="card" ref={ref} aria-label={node.name} style={{ "--accent": accentOf(node.id) } as React.CSSProperties}>
      <button className="close" onClick={() => select(node.parent)} aria-label={parent ? `Close and go up to ${parent.name}` : "Close and go back to the world"}>
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
      </button>
      <h2>
        {node.kind === "club" && <span className="mono" aria-hidden="true" style={{ background: node.colours?.value[0] ?? "#9AA5A0", color: ink(node.colours?.value[0]), borderColor: node.colours?.value[1] ?? "transparent" }}>{monogram(node.name)}</span>}
        {node.name}
      </h2>
      <p className="summary">{node.summary}</p>
      {node.kind === "club" ? <><Connections node={node} /><h3>The club</h3><Facts node={node} /></> : <><Facts node={node} /><Connections node={node} /></>}
      <Links title="Confederations" nodes={kids.filter((k) => k.kind === "confederation")} />
      <Links title="For national teams" nodes={comps.filter((c) => c.kind === "competition" && c.entrants === "national-teams")} />
      <Links title={node.kind === "association" ? "Leagues and cups" : "For clubs"} nodes={comps.filter((c) => c.kind === "competition" && c.entrants === "clubs")} />
      <Links title="Explore in depth" nodes={countries.filter(deep)} />
      <Links title={countries.some(deep) ? "Other members" : "Members"} nodes={countries.filter((c) => !deep(c))} />
      <Links title="Clubs" nodes={kids.filter((k) => k.kind === "club").toSorted((a, b) => a.name.localeCompare(b.name))} />
      {node.kind === "competition" && <Links title={node.form === "league" ? "Champion" : "Holder"} nodes={linked(node.holder?.value.node)} />}
      {node.kind === "association" && node.depth === "listed" && <p className="note">This country is listed only. Its leagues and clubs are not in the atlas yet.</p>}
      {parent && node.kind !== "club" && <Links title={node.kind === "competition" ? "Organised by" : "Part of"} nodes={[parent]} />}
    </aside>
  );
}

export function App() {
  const selected = useAtlas((s) => s.selected);
  const story = useAtlas((s) => s.story);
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
      <Labels />
      <Breadcrumb selected={selected} />
      {story ? <StoryPanel /> : node ? <Card key={node.id} node={node} /> : (
        <header className="intro">
          <h1>Football Atlas</h1>
          <p>See how world football fits together, from the people who run it down to the clubs on the grass.</p>
          <button className="go" onClick={() => openStory(stories[0].id)}>Start here: {stories[0].title.toLowerCase()}</button>
          <ul className="more">
            <li><button onClick={() => select("body:fifa")}>Explore from the top with FIFA</button></li>
            {stories.slice(1).map((s) => <li key={s.id}><button onClick={() => openStory(s.id)}>{s.title}</button></li>)}
          </ul>
        </header>
      )}
    </main>
  );
}
