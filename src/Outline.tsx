// The whole atlas as a plain nested list. Same data, same selection and same cards as the 3D view.
import { useEffect, useState } from "react";
import { Mark } from "./marks";
import { trail, type PlacedNode } from "./nav";
import { graph, select, useAtlas } from "./store";

const RANK = { body: 0, confederation: 1, competition: 2, association: 3, club: 4 };
const order = (list: PlacedNode[]) => list.toSorted((a, b) => RANK[a.kind] - RANK[b.kind] || (a.kind === "competition" ? 0 : a.name.localeCompare(b.name)));
const ROOTS = order(graph.nodes.filter((n) => !n.parent));

function Branch({ node, path }: { node: PlacedNode; path: string[] }) {
  const kids = graph.children.get(node.id) ?? [], here = path.at(-1) === node.id, on = path.includes(node.id);
  const [open, setOpen] = useState(on || !node.parent);
  useEffect(() => { if (on) setOpen(true); }, [on]);
  return (
    <li>
      <div className="row">
        {kids.length ? (
          <button className="fold" aria-expanded={open} aria-label={`${open ? "Fold" : "Unfold"} ${node.name}, ${kids.length} inside`} onClick={() => setOpen(!open)}>
            <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M4 2l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
        ) : <i className="fold" />}
        <button className="name" id={`row-${node.id}`} aria-current={here ? "true" : undefined} onClick={() => select(node.id)}><Mark node={node} logos={false} />{node.name}</button>
      </div>
      {open && kids.length > 0 && <ul>{order(kids).map((k) => <Branch key={k.id} node={k} path={path} />)}</ul>}
    </li>
  );
}

export function Outline() {
  const selected = useAtlas((s) => s.selected), path = trail(graph, selected).map((n) => n.id);
  useEffect(() => { if (selected) document.getElementById(`row-${selected}`)?.scrollIntoView({ block: "nearest" }); }, [selected]);
  return <nav className="outline" aria-label="The atlas as a list"><ul>{ROOTS.map((n) => <Branch key={n.id} node={n} path={path} />)}</ul></nav>;
}
