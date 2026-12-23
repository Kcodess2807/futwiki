// The planet with its words: every place in the atlas gets a name, one short text, a few numbers and somewhere to go next.
import { lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import type { PlacedNode } from "../nav";
import { Planet } from "../planet/Planet";
import { championOf, CONTINENT, PLAYERS, viewAt } from "../planet/views";
import { graph, openMuseum, openStory, select, stories, useAtlas } from "../store";
import type { Fact, Id, Known } from "../types";
import { Credits } from "./Flight";
import { Ground } from "./Ground";
import { GROUNDS } from "../grounds";

const Prize = lazy(() => import("./Prize"));

/** Real people and trophies with a photograph of their own, standing in front of their place. */
const STAR: Record<Id, string> = {
  "body:fifa": "wc", "comp:fifa-world-cup": "wc", "comp:uefa-champions-league": "ucl", "comp:uefa-euro": "euro", "comp:fa-cup": "fa-cup",
  "assoc:arg": "messi", "assoc:usa": "pulisic", "assoc:mar": "hakimi", "assoc:jpn": "kubo", "assoc:nzl": "wood", "assoc:eng": "saka-eng", "club:arsenal": "saka-ars",
};
const TELLS: Record<Id, string[]> = { "club:arsenal": ["club-season", "club-versus-country"], "comp:uefa-champions-league": ["reach-champions-league"] };

type Figure = [string, Known<unknown>, ReactNode?];
const count = (n: number) => n.toLocaleString("en-GB"), short = (n: PlacedNode) => n.name.replace(/^(UEFA|FIFA|AFC|CAF|OFC|Concacaf|CONMEBOL) /, "");
function figures(n: PlacedNode): Figure[] {
  switch (n.kind) {
    case "body": case "confederation": return [["members", n.members]];
    case "association": { const c = championOf(graph, n.id); return c ? [["clubs in the top league", c.league.fieldSize]] : []; }
    case "competition": return [[n.entrants === "clubs" ? "clubs" : "teams", n.fieldSize], [n.state === "announced" ? "announced" : "started", n.founded]];
    case "club": return [["league titles", n.titles], ["founded", n.founded], [`seats at ${n.stadium?.value.name}`, n.stadium?.value.capacity ? n.stadium : null, n.stadium?.value.capacity && count(n.stadium.value.capacity)]];
  }
}
/** Where one can go from here besides the names on the map. */
function onward(n: PlacedNode): PlacedNode[] {
  const kids = graph.children.get(n.id) ?? [];
  if (n.kind === "club") return [...new Set(graph.edges.filter((e) => e.from === n.id && (e.type === "plays-in" || e.type === "qualifies-for")).map((e) => e.to))].map((id) => graph.byId.get(id)!);
  if (n.kind === "competition") return kids.filter((k) => k.kind === "club").sort((a, b) => a.name.localeCompare(b.name));
  return kids.filter((k) => k.kind === "competition");
}

function Words({ node, map, turn }: { node?: PlacedNode; map: boolean /* the map is showing, not the photograph */; turn: () => void }) {
  if (!node) return (
    <div className="low home">
      <h1>The whole game on one planet</h1>
      <p>{graph.nodes.filter((n) => n.kind === "association").length} countries and {graph.nodes.filter((n) => n.kind === "club").length} clubs, each where it really is. Follow the ball, or spin the planet and dive in.</p>
      <div className="does"><button className="pill" onClick={() => openStory(stories[0].id)}>Start with one club’s season</button><button className="pill line" onClick={() => select("body:fifa")}>Who runs it all</button></div>
      <Credits photos={PLAYERS.map((p) => p[1])} />
    </div>
  );
  const view = viewAt(graph, node.id), star = STAR[node.id], stats = figures(node).filter((f): f is [string, Fact<unknown>, ReactNode?] => f[1] !== null && !(node.kind === "club" && f[1].value === 0)), next = onward(node);
  const held = node.kind === "competition" && node.state !== "announced" ? node.holder : node.kind === "association" ? championOf(graph, node.id)?.held ?? null : null, name = node.kind === "confederation" ? CONTINENT[node.code].name : short(node);
  const hover = (id: Id | null) => () => useAtlas.setState({ hovered: id });
  return (
    <div className={map ? "low" : "low over"}>
      <h1 className={map ? undefined : "sr"} style={{ "--n": Math.max(...name.split(" ").map((w) => w.length)) } as React.CSSProperties}>{name}</h1>
      <p>{node.summary}</p>
      {view.kind === "clubs" && <p className="hint">Taller lights have more titles. Point at one.</p>}
      {view.kind === "countries" && <p className="hint">Point at a country to see who plays there.</p>}
      {(stats.length > 0 || held) && <dl>
        {stats.map(([label, f, show]) => <div key={label}><dd>{show ?? String(f.value)}</dd><dt>{label}</dt></div>)}
        {held && <div className="held"><dd>{held.value.node && graph.byId.has(held.value.node) ? <button onClick={() => select(held.value.node!)}>{held.value.name}</button> : held.value.name}</dd><dt>{node.kind === "association" ? "champions" : "won it last"}, {held.value.edition}</dt></div>}
      </dl>}
      <div className="does">
        {node.kind === "club" && <button className="pill" onClick={() => openMuseum(node.id)}>Enter the museum</button>}
        <button className={node.kind === "club" ? "pill line" : "pill"} onClick={() => useAtlas.setState({ facts: true })}>All the facts</button>
        {node.kind === "club" && GROUNDS[node.id] && <button className="pill line" onClick={turn}>{map ? "See the ground" : "Rivals on the map"}</button>}
        {(TELLS[node.id] ?? []).map((id) => <button key={id} className="pill line" onClick={() => openStory(id)}>{stories.find((t) => t.id === id)!.title}</button>)}
      </div>
      {next.length > 0 && <nav aria-label={node.kind === "club" ? "Plays in this season" : node.kind === "competition" ? "Clubs" : "Competitions"}><ul className="clubs">{node.kind === "club" && <li className="lead">Plays in</li>}{next.map((c) => <li key={c.id}><button onClick={() => select(c.id)} onPointerEnter={hover(c.id)} onPointerLeave={hover(null)}>{short(c)}</button></li>)}</ul></nav>}
      <Credits photos={star ? [star] : []} grounds={node.kind === "club" ? [node.id] : view.lit.map((n) => championOf(graph, n.id)?.club.id ?? n.id).filter((id) => GROUNDS[id])} facts={[...stats.map(([l, f]) => [l[0].toUpperCase() + l.slice(1), f] as [string, Fact<unknown>]), ...(held ? [["Winner", held] as [string, Fact<unknown>]] : [])]} />
    </div>
  );
}

export default function Journey() {
  const place = useAtlas((s) => s.selected), card = useAtlas((s) => s.facts), node = place ? graph.byId.get(place) : undefined;
  const ground = place ? GROUNDS[place] : undefined, [onMap, setOnMap] = useState(false), [landed, setLanded] = useState<string>(), [covered, setCovered] = useState(false), photo = !!ground && !onMap && landed === place;
  useEffect(() => { setOnMap(false); setCovered(false); }, [place]);
  useEffect(() => { setLanded(undefined); const t = setTimeout(() => setLanded(place ?? undefined), matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 1250); return () => clearTimeout(t); }, [place]); // the flight comes down first
  useEffect(() => { if (!photo) setCovered(false); }, [photo]);
  const star = ground && !onMap ? undefined : place ? STAR[place] : undefined;
  const [seen, setSeen] = useState<string>(); // the figure waits for the flight to land
  useEffect(() => { setSeen(undefined); const t = setTimeout(() => setSeen(star), 700); return () => clearTimeout(t); }, [star]);
  return (
    <div className={`journey planet${card && node ? " told" : ""}${ground && !onMap ? " photo" : ""}`}>
      <Planet place={place} card={card && !!node} star={!!star} asleep={covered} />
      {photo && node && <Ground key={place} file={ground!.file} name={node.name} tone={(node.kind === "club" && node.colours?.value[0]) || "#10141c"} onReady={() => setTimeout(() => setCovered(true), 1000)} />}
      {photo && covered && node?.kind === "club" && <Suspense fallback={null}><Prize key={place} club={node.id} cup={!!node.titles?.value} /></Suspense>}
      <div className="shade" />
      {seen && <img key={seen} className={`star ${seen}`} src={`${import.meta.env.BASE_URL}photos/${seen}.webp`} alt="" draggable={false} />}
      <div className="copy"><div key={place}><Words node={node} map={!ground || onMap} turn={() => setOnMap(!onMap)} /></div></div>
    </div>
  );
}
