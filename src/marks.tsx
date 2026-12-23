// Real flags and official logos (data/flags.json, data/marks.json; pulled by scripts/pull-marks.cjs).
import flags from "../data/flags.json";
import marks from "../data/marks.json";
import type { PlacedNode } from "./nav";

const FLAGS = flags.flags as Record<string, { at: number; shape: number } | undefined>;
const MARKS = marks as Record<string, { file: string } | undefined>;

/** Where a member's flag sits on the sheet and how wide it is for its height. A member without a settled flag gets plain cloth. */
export const flagOf = (code: string) => FLAGS[code] ?? { at: flags.blank, shape: 1.5 };
export const SHEET = { cols: flags.cols, rows: flags.rows };

/** Bodies whose logo spells their name: on the pitch the logo is the label. Concacaf's lettering is too small for that. */
export const logoOf = (n: PlacedNode) => (n.kind === "body" || (n.kind === "confederation" && n.id !== "conf:concacaf")) && MARKS[n.id] ? import.meta.env.BASE_URL + MARKS[n.id]!.file : null;

/** A country's flag or a body's logo, where the atlas holds one. Decoration only: the name always stands beside it. */
export function Mark({ node, logos = true }: { node: PlacedNode; logos?: boolean }) {
  if (node.kind === "association") {
    const f = FLAGS[node.fifaCode];
    return f ? <i className="flag" style={{ aspectRatio: f.shape, backgroundSize: `${flags.cols * 100}% ${flags.rows * 100}%`, backgroundPosition: `${((f.at % flags.cols) / (flags.cols - 1)) * 100}% ${(Math.floor(f.at / flags.cols) / (flags.rows - 1)) * 100}%` }} /> : null;
  }
  const m = logos ? MARKS[node.id] : undefined;
  return m ? <img className="mark" src={import.meta.env.BASE_URL + m.file} alt="" /> : null;
}
