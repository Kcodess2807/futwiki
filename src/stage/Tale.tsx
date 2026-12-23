// A guided story, told in full-screen photographs: one picture, one heading and one or two sentences per step.
import { graph, openStory, select, stories, useAtlas } from "../store";
import { Credits, Flight } from "./Flight";
import { SCENES } from "./World";

/** The twenty places of a league table: who goes up to Europe and, when asked, who goes down. */
const Ladder = ({ down }: { down: boolean }) => (
  <div className="ladder" role="img" aria-label={`A league table of twenty places. The top four go to the Champions League.${down ? " The bottom three go down a level." : ""}`}>
    <ol>{Array.from({ length: 20 }, (_, i) => <li key={i} className={i < 4 ? "up" : down && i > 16 ? "down" : undefined}>{i + 1}</li>)}</ol>
    <b className="up">Up to the Champions League</b>{down && <b className="down">Down to the league below</b>}
  </div>
);
const Places = () => <dl className="places"><div><dt>4</dt><dd>for each of the strongest leagues</dd></div><div><dt>3 or 2</dt><dd>for the leagues behind them</dd></div><div><dt>1</dt><dd>for most countries: the champion</dd></div></dl>;

export default function Tale() {
  const { id, step } = useAtlas((s) => s.story)!, story = stories.find((s) => s.id === id)!, now = story.steps[step], last = step === story.steps.length - 1;
  return (
    <Flight key={id} scenes={story.steps.map((s) => s.scene)} at={step} go={(n) => openStory(id, n)} className="tale" steer={
      <div className="steer">
        <p className="sr" aria-live="polite">{now.title}. {now.text}</p>
        <div className="controls">
          <button onClick={() => openStory(id, step - 1)} disabled={step === 0}>Back</button>
          {last ? <button className="next" onClick={() => select(now.focus)}>Explore {graph.byId.get(now.focus)!.name}</button> : <button className="next" onClick={() => openStory(id, step + 1)}>Next</button>}
          <span>{step + 1} of {story.steps.length}</span>
        </div>
        <button className="leave" onClick={() => select(null)}>Leave the story</button>
        <Credits photos={SCENES[now.scene].photos} facts={now.source ? [["Match calendar", { source: now.source, asOf: "2026-12-23" }]] : []} />
      </div>}>
      {now.graphic === "places" ? <Places /> : now.graphic && <Ladder down={now.graphic === "up-and-down"} />}
      <div className={`tell t-${now.scene}`}>
        <h1 className={SCENES[now.scene].word ? "sr" : undefined}>{now.title}</h1>
        <p className="step">{now.text}</p>
        {last && <ul className="more">{stories.filter((s) => s.id !== id).map((s) => <li key={s.id}><button onClick={() => openStory(s.id)}>{s.title}</button></li>)}</ul>}
      </div>
    </Flight>
  );
}
