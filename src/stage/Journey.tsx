// The way down from the world to one club: what each of the four scenes says.
import { graph, openMuseum, openStory, select, stories, useAtlas } from "../store";
import type { Id } from "../types";
import { Credits, Flight } from "./Flight";
import { fact, STAGES, stageOf } from "./stages";

const CONTINENTS: [Id, string][] = [["conf:uefa", "Europe"], ["conf:conmebol", "South America"], ["conf:concacaf", "North America"], ["conf:caf", "Africa"], ["conf:afc", "Asia"], ["conf:ofc", "Oceania"]];
const clubs = graph.nodes.filter((n) => n.parent === "league:eng-1").sort((a, b) => a.name.localeCompare(b.name));

const COPY = [
  () => <>
    <h1 className="sr">Football Atlas</h1>
    <nav className="sr" aria-label="Continents">{CONTINENTS.map(([id, name]) => <button key={id} onFocus={() => useAtlas.setState({ hovered: id })} onBlur={() => useAtlas.setState({ hovered: null })} onClick={() => select(id)}>{name}</button>)}</nav>
    <div className="foot"><p>Six continents, {fact<number>("body:fifa", "members").value} countries, one trophy. Choose where to go in.</p>
      <div className="does"><button className="pill" onClick={() => openStory(stories[0].id)}>Start with one club’s season</button><Credits scene="globe" facts={[["Member countries", fact("body:fifa", "members")]]} /></div></div>
  </>,
  () => <div className="side">
    <h1>{fact<number>("comp:uefa-champions-league", "fieldSize").value} clubs want this cup</h1>
    <p>It is the Champions League, the biggest prize for a club in Europe. Most clubs earn a place by finishing near the top of their own league the season before.</p>
    <div className="does"><button className="pill" onClick={() => select("league:eng-1")}>Next: the Premier League</button><button className="pill line" onClick={() => select("comp:uefa-champions-league")}>See who is in it</button></div>
    <Credits scene="ucls" facts={[["Number of clubs", fact("comp:uefa-champions-league", "fieldSize")]]} />
  </div>,
  () => <div className="low">
    <h1>Twenty clubs, 38 matches, one champion</h1>
    <p>Arsenal lifting the title in 2026, their first in 22 years.</p>
    <nav aria-label="Clubs of the Premier League"><ul className="clubs">{clubs.map((c) => <li key={c.id}><button onClick={() => select(c.id)}>{c.name}</button></li>)}</ul></nav>
    <Credits scene="champs" facts={[["Format", fact("league:eng-1", "format")], ["Champion", fact("league:eng-1", "holder")]]} />
  </div>,
  () => { const a = "club:arsenal", titles = fact<number>(a, "titles"), founded = fact<number>(a, "founded"), ground = fact<{ name: string; capacity: number }>(a, "stadium"); return <div className="club">
    <h1 className="sr">Arsenal</h1>
    <p>Started in 1886 by workers at a weapons factory. Champions of England again in 2026.</p>
    <dl><div><dd>{titles.value}</dd><dt>league titles</dt></div><div><dd>{founded.value}</dd><dt>founded</dt></div><div><dd>{ground.value.capacity.toLocaleString("en-GB")}</dd><dt>seats at the Emirates</dt></div></dl>
    <ul className="go-on"><li><button onClick={() => openMuseum(a)}>Enter the museum</button></li><li><button onClick={() => openStory("club-season")}>One season with Arsenal</button></li><li><button onClick={() => openStory("club-versus-country")}>Club versus country</button></li></ul>
    <Credits scene="arsenal" facts={[["League titles", titles], ["Founded", founded], ["Stadium", ground]]} />
  </div>; },
];

const SCENES = STAGES.map((s) => s.scene);
export default function Journey() {
  const at = stageOf(useAtlas((s) => s.selected)), Words = COPY[at];
  return <Flight scenes={SCENES} at={at} go={(n) => select(STAGES[n].id)} className={`at${at}`}><Words /></Flight>;
}
