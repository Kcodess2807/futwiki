// The words on top of the journey, and what the wheel, a finger and the keyboard do to it.
import { useEffect, useRef } from "react";
import photos from "../../data/photos.json";
import { graph, openMuseum, openStory, select, stories, useAtlas } from "../store";
import type { Id } from "../types";
import { fact, open, pos, STAGES, stageOf } from "./stages";
import World from "./World";

const CONTINENTS: [Id, string][] = [["conf:uefa", "Europe"], ["conf:conmebol", "South America"], ["conf:concacaf", "North America"], ["conf:caf", "Africa"], ["conf:afc", "Asia"], ["conf:ofc", "Oceania"]];
const clubs = graph.nodes.filter((n) => n.parent === "league:eng-1").sort((a, b) => a.name.localeCompare(b.name));
const day = (iso: string) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

function Credits({ show, facts }: { show: string[]; facts: [string, { source: string; asOf: string }][] }) {
  return (
    <details className="credits"><summary>Photos and sources</summary>
      <ul>
        {photos.filter((p) => show.includes(p.id)).map((p) => <li key={p.id}>{p.shows}. Photo by {p.author}, <a href={p.source} target="_blank" rel="noreferrer">{p.licence}</a>. {p.changes}.</li>)}
        {facts.map(([what, f]) => <li key={what}>{what}: <a href={f.source} target="_blank" rel="noreferrer">{new URL(f.source).hostname}</a>, checked {day(f.asOf)}.</li>)}
        <li>An independent guide, not connected with FIFA or any confederation, league, club or player. Names and marks belong to their owners.</li>
      </ul>
    </details>
  );
}

const COPY = [
  () => <>
    <h1 className="sr">Football Atlas</h1>
    <nav className="sr" aria-label="Continents">{CONTINENTS.map(([id, name]) => <button key={id} onFocus={() => useAtlas.setState({ hovered: id })} onBlur={() => useAtlas.setState({ hovered: null })} onClick={() => open(id)}>{name}</button>)}</nav>
    <div className="foot"><p>Six continents, {fact<number>("body:fifa", "members").value} countries, one trophy. Choose where to go in.</p>
      <div className="does"><button className="pill" onClick={() => openStory(stories[0].id)}>Start with one club’s season</button><Credits show={["wc", "messi", "pulisic", "hakimi", "wood", "kubo", "saka-eng"]} facts={[["Member countries", fact("body:fifa", "members")]]} /></div></div>
  </>,
  () => <div className="side">
    <h1>{fact<number>("comp:uefa-champions-league", "fieldSize").value} clubs want this cup</h1>
    <p>It is the Champions League, the biggest prize for a club in Europe. Most clubs earn a place by finishing near the top of their own league the season before.</p>
    <div className="does"><button className="pill" onClick={() => open("league:eng-1")}>Next: the Premier League</button><button className="pill line" onClick={() => open("comp:uefa-champions-league")}>See who is in it</button></div>
    <Credits show={["ucls"]} facts={[["Number of clubs", fact("comp:uefa-champions-league", "fieldSize")]]} />
  </div>,
  () => <div className="low">
    <h1>Twenty clubs, 38 matches, one champion</h1>
    <p>Arsenal lifting the title in 2026, their first in 22 years.</p>
    <nav aria-label="Clubs of the Premier League"><ul className="clubs">{clubs.map((c) => <li key={c.id}><button onClick={() => open(c.id)}>{c.name}</button></li>)}</ul></nav>
    <Credits show={["champs"]} facts={[["Format", fact("league:eng-1", "format")], ["Champion", fact("league:eng-1", "holder")]]} />
  </div>,
  () => { const a = "club:arsenal", titles = fact<number>(a, "titles"), founded = fact<number>(a, "founded"), ground = fact<{ name: string; capacity: number }>(a, "stadium"); return <div className="club">
    <h1 className="sr">Arsenal</h1>
    <p>Started in 1886 by workers at a weapons factory. Champions of England again in 2026.</p>
    <dl><div><dd>{titles.value}</dd><dt>league titles</dt></div><div><dd>{founded.value}</dd><dt>founded</dt></div><div><dd>{ground.value.capacity.toLocaleString("en-GB")}</dd><dt>seats at the Emirates</dt></div></dl>
    <ul className="go-on"><li><button onClick={() => openMuseum(a)}>Enter the museum</button></li><li><button onClick={() => openStory("club-season")}>One season with Arsenal</button></li><li><button onClick={() => openStory("club-versus-country")}>Club versus country</button></li></ul>
    <Credits show={["saka-ars"]} facts={[["League titles", titles], ["Founded", founded], ["Stadium", ground]]} />
  </div>; },
];

export default function Journey() {
  const at = stageOf(useAtlas((s) => s.selected)), root = useRef<HTMLDivElement>(null), cover = useRef<HTMLDivElement>(null), backs = useRef<HTMLDivElement>(null), veils = useRef<HTMLDivElement>(null), copy = useRef<HTMLDivElement>(null), first = useRef(true);
  if (first.current) { pos.p = pos.target = at; pos.v = 0; first.current = false; }
  useEffect(() => { pos.target = at; }, [at]);
  useEffect(() => {
    // Scrolling pushes the camera out of the scene; far enough, and it carries on to the next one by itself.
    // One swipe, however long, is one scene: "spent" holds until the wheel pauses or a new finger lands.
    const el = root.current!, here = () => stageOf(useAtlas.getState().selected); let timer = 0, spent = false, y0 = 0, from = 0;
    const settle = () => { const d = pos.target - here(), to = Math.max(0, Math.min(STAGES.length - 1, here() + (Math.abs(d) > 0.13 ? Math.sign(d) : 0))); if (to === here()) pos.target = to; else { pos.target = to; spent = true; select(STAGES[to].id); } };
    const push = (d: number) => { if (spent) return; pos.target = Math.max(here() - 0.3, Math.min(here() + 0.3, pos.target + d)); pos.target = Math.max(-0.04, Math.min(STAGES.length - 1 + 0.04, pos.target)); if (Math.abs(pos.target - here()) >= 0.28) settle(); };
    const wheel = (e: WheelEvent) => { if ((e.target as Element).closest(".credits[open]")) return; e.preventDefault(); if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; push(e.deltaY * (e.deltaMode ? 0.03 : 0.0011)); clearTimeout(timer); timer = window.setTimeout(() => { if (!spent) settle(); spent = false; }, 170); };
    const down = (e: TouchEvent) => { spent = false; y0 = e.touches[0].clientY; from = here(); }, move = (e: TouchEvent) => { if ((e.target as Element).closest(".credits[open]")) return; if (here() === from) push((y0 - e.touches[0].clientY) * 0.0028 - (pos.target - here())); }, up = () => settle();
    const key = (e: KeyboardEvent) => { if ((e.target as Element).closest("input, .credits")) return; const d = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const to = here() + d; if (to >= 0 && to < STAGES.length) select(STAGES[to].id); };
    el.addEventListener("wheel", wheel, { passive: false }); el.addEventListener("touchstart", down, { passive: true }); el.addEventListener("touchmove", move, { passive: true }); el.addEventListener("touchend", up); addEventListener("keydown", key);
    return () => { clearTimeout(timer); el.removeEventListener("wheel", wheel); el.removeEventListener("touchstart", down); el.removeEventListener("touchmove", move); el.removeEventListener("touchend", up); removeEventListener("keydown", key); document.body.style.cursor = ""; };
  }, []);
  const Words = COPY[at];
  return (
    <div className={`journey at${at}`} ref={root}>
      <div className="backs" ref={backs}>{STAGES.map((s) => <div key={s.back} style={{ background: s.back }} />)}</div>
      <World cover={cover} backs={backs} veils={veils} copy={copy} />
      <div className="veils" ref={veils}>{STAGES.map((s) => <div key={s.back} />)}</div>
      <div className="cover" ref={cover} />
      <div className="copy" ref={copy}><div key={at}><Words /></div></div>
    </div>
  );
}
