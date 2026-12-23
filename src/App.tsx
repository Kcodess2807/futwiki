import { Component, lazy, Suspense, useEffect, useRef } from "react";
import { ink } from "./club";
import { Learn } from "./Learn";
import { logoOf, Mark } from "./marks";
import { Outline } from "./Outline";
import { arcsOf, confedOf, trail, type PlacedNode } from "./nav";
import { Scene } from "./scene/Scene";
import { Search } from "./Search";
import { ACCENT, CHALK, graph, openStory, select, stories, useAtlas, useView, openMuseum, openLearn, has3D } from "./store";
import { StoryPanel } from "./Story";
import type { Edge, Fact, Id, Known } from "./types";

const accentOf = (id: Id) => { const c = confedOf(graph, id); return c ? ACCENT[c] : CHALK; };
const day = (iso: string) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

function Bar({ selected }: { selected: Id | null }) {
  const path = trail(graph, selected), inside = useAtlas((s) => s.museum !== null), learn = useAtlas((s) => s.learn), list = useAtlas((s) => s.list);
  const ref = useRef<HTMLOListElement>(null);
  useEffect(() => { ref.current?.scrollTo(ref.current.scrollWidth, 0); }, [selected, inside]); // on a narrow screen, keep "here" in view
  return (
    <header className="bar">
      <button className="brand" onClick={() => select(null)} aria-label="Football Atlas, back to the world">
        <svg viewBox="0 0 28 28" aria-hidden="true"><circle cx="14" cy="14" r="13" fill="#fff" /><path d="M14 8.2l5.6 4.1-2.1 6.5h-7l-2.1-6.5z" fill="#0e1217" /><path d="M14 8.2V1.4M19.6 12.3l6.4-2.1M17.5 18.8l4 5.5M10.5 18.8l-4 5.5M8.4 12.3L2 10.2" stroke="#0e1217" strokeWidth="1.7" /></svg>
        Football Atlas
      </button>
      <nav className="trail" aria-label="Where you are">
        <ol ref={ref}>
          <li>{selected || learn ? <button onClick={() => select(null)}>World</button> : <span aria-current="page">World</span>}</li>
          {path.map((n) => (
            <li key={n.id}>{n.id === selected && !inside ? <span aria-current="page">{n.name}</span> : <button onClick={() => select(n.id)}>{n.name}</button>}</li>
          ))}
          {inside && <li><span aria-current="page">Museum</span></li>}
          {learn && <li><span aria-current="page">How the game works</span></li>}
        </ol>
      </nav>
      <div className="tools">
        <button aria-current={learn ? "true" : undefined} onClick={() => openLearn()} aria-label="How the game works"><svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"><path d="M10 5C8 3.6 5.4 3.2 2.5 3.4v12c2.9-.2 5.5.2 7.5 1.6 2-1.4 4.6-1.8 7.5-1.600v-12C14.6 3.2 12 3.6 10 5zM10 5v12" /></svg><span>How the game works</span></button>
        {has3D && <button aria-pressed={list} onClick={() => { if (learn) select(null); useAtlas.setState({ list: !list }); }} aria-label={list ? "Show in 3D" : "Show as a list"}><svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{list ? <path d="M10 2l7 4v8l-7 4-7-4V6zM3 6l7 4 7-4M10 10v8" /> : <path d="M3 5h2M8 5h9M3 10h2M8 10h9M3 15h2M8 15h9" />}</svg><span>{list ? "3D" : "List"}</span></button>}
      </div>
      <Search />
    </header>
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
      {[...visible].map(([id, role]) => { const node = graph.byId.get(id)!, logo = logoOf(node); return (
        <button key={id} id={`label-${id}`} className={`label ${role}${logo ? " logo" : ""}`} onClick={() => select(id)}
          onPointerEnter={() => useAtlas.setState({ hovered: id })} onPointerLeave={() => useAtlas.setState({ hovered: null })}>
          {logo ? <img src={logo} alt={shortName(node)} /> : <><Mark node={node} logos={id === "conf:concacaf"} />{shortName(node)}</>}
        </button>
      ); })}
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

const YEAR = /founded|started|announced/i;
function Facts({ node }: { node: PlacedNode }) {
  const rows = rowsFor(node);
  // Most cards draw on one page: say so once. Rows from elsewhere name their own source.
  const known = rows.map((r) => r[1]).filter((f) => f !== null);
  const key = (f: Fact<unknown>) => f.source + f.asOf;
  // Plain numbers are worth reading from across the room.
  const big = rows.filter((r): r is [string, Fact<number>] => typeof r[1]?.value === "number" && !(node.kind === "club" && r[1].value === 0));
  const main = known.toSorted((a, b) => known.filter((f) => key(f) === key(b)).length - known.filter((f) => key(f) === key(a)).length)[0];
  return (
    <>
      {big.length > 1 && <dl className="figures">{big.map(([label, f]) => <div key={label}><dt>{label}</dt><dd>{f!.value.toLocaleString("en-GB", { useGrouping: !YEAR.test(label) })}</dd></div>)}</dl>}
      <dl className="facts">{rows.filter((r) => !big.some((b) => b[0] === r[0]) || r[1]?.note).map(([label, fact, show]) => <FactRow key={label} label={label} fact={fact} show={show} own={!!fact && key(fact) !== key(main)} />)}</dl>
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
        {nodes.map((n) => <li key={n.id}><button onClick={() => select(n.id)}><Mark node={n} logos={false} />{n.name}</button></li>)}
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
    const rows = list.map((e) => ({ id: e.from === node.id ? e.to : e.from, label: e.label }));
    const sources = [...new Map(list.map((e) => [e.source, e])).values()];
    return (
      <section key={title}>
        <h3>{title}</h3>
        <ul className="arcs">
          {rows.map((r) => (
            <li key={r.id}>
              <button onClick={() => select(r.id)}>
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

/** One line under the name, so a newcomer knows what kind of thing this is. */
function whatIs(n: PlacedNode): string {
  switch (n.kind) {
    case "body": return "Governing body of world football";
    case "confederation": return `Confederation for ${n.region}`;
    case "association": return `National association in ${graph.byId.get(n.parent!)!.name}`;
    case "club": return `${graph.byId.get(n.parent!)!.name} club`;
    case "competition": return n.scope === "domestic" ? `${n.form === "league" ? (n.tier === 1 ? "Top league" : "Second league") : "National cup"} in ${graph.byId.get(n.country!)!.name}`
      : `${n.gender === "women" ? "Women's competition" : "Competition"} for ${n.entrants === "clubs" ? "clubs" : "national teams"}`;
  }
}

const MuseumPanel = lazy(() => import("./MuseumPanel"));
/** Pointing at the museum door is enough to start loading the hall behind it. */
const fetchHall = () => { void import("./MuseumPanel"); void import("./scene/Museum"); for (const f of ["hall-4k.webp", "light-1k.hdr"]) void fetch(import.meta.env.BASE_URL + "museum/" + f); };

function Card({ node }: { node: PlacedNode }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => { ref.current?.scrollTo(0, 0); }, [node.id]);
  const kids = graph.children.get(node.id) ?? [];
  const comps = kids.filter((k) => k.kind === "competition");
  const countries = kids.filter((k) => k.kind === "association").toSorted((a, b) => a.name.localeCompare(b.name));
  const deep = (k: PlacedNode) => k.kind === "association" && k.depth === "full";
  const linked = (id?: Id) => { const n = id ? graph.byId.get(id) : undefined; return n ? [n] : []; };
  const parent = node.parent ? graph.byId.get(node.parent) : undefined;
  const cloth = node.kind === "club" ? node.colours?.value : undefined;
  return (
    <aside className="card" ref={ref} aria-label={node.name} style={{ "--accent": accentOf(node.id), ...(cloth && { "--team": cloth[0], "--on": ink(cloth[0]), "--trim": cloth[1] ?? cloth[0] }) } as React.CSSProperties}>
      <div className="head">
        <Mark node={node} />
        <h2>{node.name}</h2>
        <p>{whatIs(node)}</p>
        <button className="close" onClick={() => select(node.parent)} aria-label={parent ? `Close and go up to ${parent.name}` : "Close and go back to the world"}>
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
        </button>
      </div>
      <div className="body">
      <p className="summary">{node.summary}</p>
      {node.kind === "club" && <button className="go enter" onPointerEnter={fetchHall} onFocus={fetchHall} onClick={() => openMuseum(node.id)}>Enter the museum</button>}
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
      </div>
    </aside>
  );
}

/** If the 3D view breaks, for example because the graphics driver gives up, the list takes over. */
class Unless3D extends Component<{ children: React.ReactNode }> {
  state = { broken: false };
  static getDerivedStateFromError() { return { broken: true }; }
  componentDidCatch(e: unknown) { console.warn("3D view failed, showing the list instead.", e); useAtlas.setState({ list: true }); }
  render() { return this.state.broken ? null : this.props.children; }
}

export function App() {
  const selected = useAtlas((s) => s.selected);
  const story = useAtlas((s) => s.story), inside = useAtlas((s) => s.museum !== null), learn = useAtlas((s) => s.learn), list = useAtlas((s) => s.list);
  const node = selected ? graph.byId.get(selected) : undefined;
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { const s = useAtlas.getState(); select(s.museum !== null ? s.selected : null); } }; // out of the museum first, then back to the world
    addEventListener("keydown", esc);
    return () => removeEventListener("keydown", esc);
  }, []);
  useEffect(() => { document.title = learn ? "How the game works, Football Atlas" : node ? `${node.name}, Football Atlas` : "Football Atlas"; }, [node, learn]);
  return (
    <main className={learn ? "reading" : list ? "listing" : node ? undefined : "home"}>
      {!list && <Unless3D><Suspense fallback={null}><Scene /></Suspense></Unless3D>}
      {!list && !inside && !learn && <Labels />}
      {list && !learn && <Outline />}
      <Bar selected={selected} />
      {learn ? <Learn /> : story ? <StoryPanel /> : inside ? <Suspense fallback={null}><MuseumPanel key={selected} /></Suspense> : node ? <Card key={node.id} node={node} /> : !list && (
        <section className="intro">
          <h1>Football Atlas</h1>
          <div className="lead">
            <p>See how world football fits together, from the people who run it down to the clubs on the grass.</p>
            <div className="actions">
              <button className="go" onClick={() => openStory(stories[0].id)}>Start here</button>
              <button className="go quiet" onClick={() => select("body:fifa")}>Explore from the top</button>
            </div>
          </div>
          <ul className="features">{stories.map((s) => <li key={s.id}><button onClick={() => openStory(s.id)}><strong>{s.title}</strong><span>{s.blurb}</span></button></li>)}<li><button onClick={() => openLearn()}><strong>How the game works</strong><span>Eight short reads, from offside to transfers.</span></button></li></ul>
          <p className="legal">An independent guide, not connected with FIFA or any confederation, league or club. Logos and names belong to their owners and are shown only to identify them. Stadium photograph: Orlando Stadium, by Poly Haven.</p>
        </section>
      )}
    </main>
  );
}
