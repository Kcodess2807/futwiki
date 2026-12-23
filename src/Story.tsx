// A guided story: a few sentences per step while the camera does the walking.
import { useEffect } from "react";
import { graph, openStory, select, stories, useAtlas } from "./store";
import { Checked } from "./App";

export function StoryPanel() {
  const { id, step } = useAtlas((s) => s.story)!;
  const story = stories.find((s) => s.id === id)!;
  const now = story.steps[step], last = step === story.steps.length - 1;
  const go = (n: number) => openStory(id, n);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" && !last) go(step + 1);
      if (e.key === "ArrowLeft" && step > 0) go(step - 1);
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  });
  return (
    <aside className="card story" aria-label={`Story: ${story.title}`}>
      <div className="head">
      <h2>{story.title}</h2>
      <button className="close" onClick={() => select(null)} aria-label="Leave the story and go back to the world">
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
      </button>
      </div>
      <div className="body">
      <p className="step" aria-live="polite">{now.text}</p>
      {now.source && <Checked f={{ asOf: "2026-12-23", source: now.source }} of="this step" />}
      <div className="controls">
        <button onClick={() => go(step - 1)} disabled={step === 0}>Back</button>
        <span>{step + 1} of {story.steps.length}</span>
        {last ? <button className="next" onClick={() => select(now.focus)}>Explore {graph.byId.get(now.focus)!.name}</button>
          : <button className="next" onClick={() => go(step + 1)}>Next</button>}
      </div>
      {last && (
        <>
          <h3>Another story</h3>
          <ul className="links">{stories.filter((s) => s.id !== id).map((s) => <li key={s.id}><button onClick={() => openStory(s.id)}>{s.title}</button></li>)}</ul>
        </>
      )}
      </div>
    </aside>
  );
}
