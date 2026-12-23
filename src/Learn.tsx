// "How the game works": eight short reads beside a pitch drawn in light. Without 3D, each has a plain drawing instead.
import { lazy, Suspense, useEffect, useRef } from "react";
import topics from "../data/learn.json";
import { Sources } from "./App";
import { Credits } from "./stage/Flight";
import { openLearn, openStory, select, stories, useAtlas } from "./store";

const Field = lazy(() => import("./stage/Pitch"));

const LINE = { fill: "none", stroke: "#fff", strokeWidth: 1.2, opacity: 0.75 };
/** A pitch seen from above, 105 by 68 metres, attacking to the right. */
const Pitch = ({ children, label }: { children?: React.ReactNode; label: string }) => (
  <svg className="drawing" viewBox="-2 -2 109 72" role="img" aria-label={label}>
    <rect x="-2" y="-2" width="109" height="72" rx="3" fill="#3f7a35" />
    {[0, 2, 4, 6].map((i) => <rect key={i} x={i * 15} y="0" width="15" height="68" fill="#468539" />)}
    <g {...LINE} strokeWidth=".5"><rect width="105" height="68" /><path d="M52.5 0v68M16.5 13.8H0M16.5 13.8v40.4H0M88.5 13.8H105M88.5 13.8v40.4H105M5.5 24.8H0M5.5 24.8v18.4H0M99.5 24.8H105M99.5 24.8v18.4H105" /><circle cx="52.5" cy="34" r="9.15" /></g>
    {children}
  </svg>
);
const Dot = ({ x, y, fill, text }: { x: number; y: number; fill: string; text?: string }) => <g><circle cx={x} cy={y} r="2.6" fill={fill} stroke="#0e1115" strokeWidth=".4" />{text && <text x={x} y={y + 6.6} fontSize="3.6" fontWeight="650" textAnchor="middle" fill="#fff">{text}</text>}</g>;
const RED = "#e5484d", SKY = "#8ec5ff", GOLD = "#ffd34d";

const PICTURES: Record<string, () => React.ReactNode> = {
  pitch: () => <Pitch label="A pitch from above, with the two penalty areas, the halfway line and the two goals marked.">
    {[[11.5, "Penalty area", 59], [93.5, "Penalty area", 59]].map(([x, t, y]) => <text key={x} x={x} y={y} fontSize="3.4" fontWeight="650" textAnchor="middle" fill="#fff">{t}</text>)}
    <text x="52.5" y="35.2" fontSize="3.4" fontWeight="650" textAnchor="middle" fill="#fff">Kick-off</text>
    <path d="M0 30.3h-1.6v7.4H0M105 30.3h1.6v7.4H105" stroke="#fff" fill="none" /></Pitch>,
  offside: () => <Pitch label="An attacker stands beyond the second-last defender when the pass is played, so the attacker is offside. A second attacker level with the defender is not.">
    <rect x="84" y="0" width="21" height="68" fill="#fff" opacity=".13" /><path d="M84 0v68" stroke={GOLD} strokeWidth=".7" strokeDasharray="2 1.4" />
    <path d="M62 40L89 24.5" stroke="#fff" strokeWidth=".7" strokeDasharray="1.6 1.2" />
    <Dot x={98} y={34} fill={SKY} text="Keeper" /><Dot x={84} y={46} fill={SKY} text="Second-last" /><Dot x={74} y={12} fill={SKY} />
    <Dot x={60} y={41} fill={RED} text="Passes" /><Dot x={91} y={23} fill={RED} text="Offside" /><Dot x={84} y={57} fill={RED} text="Level: fine" /><circle cx="63.6" cy="39.2" r="1.1" fill="#fff" /></Pitch>,
  cards: () => <svg className="drawing small" viewBox="0 0 120 56" role="img" aria-label="A yellow card is a warning. A red card sends the player off."><rect x="26" y="6" width="28" height="40" rx="3" fill="#ffd426" transform="rotate(-7 40 26)" /><rect x="66" y="6" width="28" height="40" rx="3" fill="#e5343a" transform="rotate(6 80 26)" /></svg>,
  formation: () => <Pitch label="A 4-3-3 formation: one goalkeeper, four defenders, three midfielders and three forwards.">
    <Dot x={6} y={34} fill={GOLD} />{[10, 26, 42, 58].map((y) => <Dot key={y} x={26} y={y} fill={SKY} />)}{[18, 34, 50].map((y) => <Dot key={y} x={50} y={y} fill="#fff" />)}{[12, 34, 56].map((y) => <Dot key={y} x={78} y={y} fill={RED} />)}
    {[[26, "4 defenders"], [50, "3 midfielders"], [78, "3 forwards"]].map(([x, t]) => <text key={t} x={x} y="66" fontSize="3.6" fontWeight="650" textAnchor="middle" fill="#fff">{t}</text>)}</Pitch>,
  table: () => <table className="drawing"><caption className="sr">An invented table after three rounds</caption><thead><tr><th>Club</th><th>Won</th><th>Drawn</th><th>Lost</th><th>Goals</th><th>Points</th></tr></thead>
    <tbody>{[["Reds", 2, 1, 0, "6–2", 7], ["Blues", 2, 0, 1, "5–2", 6], ["Greens", 2, 0, 1, "3–3", 6], ["Whites", 0, 0, 3, "1–8", 0]].map(([n, ...r]) => <tr key={n}><th>{n}</th>{r.map((v, i) => <td key={i}>{v}</td>)}</tr>)}</tbody></table>,
  calendar: () => <svg className="drawing small" viewBox="0 0 120 44" role="img" aria-label="A European season: the league from August to May, continental matches from September to May, and breaks for national teams in autumn, in March and in summer.">
    {["A", "S", "O", "N", "D", "J", "F", "M", "A", "M", "J", "J"].map((m, i) => <text key={i} x={5 + i * 10} y="6" fontSize="4.4" fontWeight="650" textAnchor="middle" fill="#fff" opacity=".8">{m}</text>)}
    {([["League", 0, 10, "#fff"], ["Continental", 1, 9, SKY], ["National teams", 10, 2, GOLD]] as const).map(([t, from, n, c], i) => <g key={t}><rect x={from * 10 + .6} y={10 + i * 11} width={n * 10 - 1.2} height="8.6" rx="1.6" fill={c} /><text x={t === "National teams" ? 98 : from * 10 + 3} y={16 + i * 11} fontSize="4.4" fontWeight="700" textAnchor={t === "National teams" ? "end" : "start"} fill={t === "National teams" ? "#fff" : "#0e1115"}>{t}</text></g>)}
    {[13, 23, 33, 73].map((x) => <rect key={x} x={x} y="32" width="4" height="8.6" rx="1" fill={GOLD} />)}</svg>,
};

export function Learn() {
  const id = useAtlas((s) => s.learn), list = useAtlas((s) => s.list), i = Math.max(0, topics.findIndex((t) => t.id === id)), now = topics[i], next = topics[i + 1], ref = useRef<HTMLElement>(null);
  useEffect(() => { ref.current?.scrollTo(0, 0); }, [i]);
  const story = now.story && stories.find((s) => s.id === now.story);
  return (
    <section className={list ? "reader" : "reader lit"} aria-label="How the game works">
      {!list && <div className="field"><Suspense fallback={null}><Field id={now.id} /></Suspense></div>}
      <nav aria-label="Topics"><h2>How the game works</h2><ol>{topics.map((t) => <li key={t.id}><button aria-current={t === now ? "true" : undefined} onClick={() => openLearn(t.id)}>{t.title}</button></li>)}</ol></nav>
      <article ref={ref} tabIndex={-1}>
        <button className="close" onClick={() => select(null)} aria-label="Close and go back to the world">
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
        </button>
        <h1>{now.title}</h1>
        {now.picture && (list || now.picture === "table") && PICTURES[now.picture]()}
        {now.text.map((t) => <p key={t}>{t}</p>)}
        <Sources list={now.sources.map((source) => ({ source, asOf: now.asOf }))} />
        {!list && now.id === "country" && <Credits photos={["saka-ars", "saka-eng"]} earth={false} />}
        <div className="actions">
          {next ? <button className="go" onClick={() => openLearn(next.id)}>Next: {next.title}</button> : <button className="go" onClick={() => select("body:fifa")}>Explore the atlas</button>}
          {story && <button className="go quiet" onClick={() => openStory(story.id)}>See it as a story</button>}
        </div>
      </article>
    </section>
  );
}
