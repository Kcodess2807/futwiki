// The one data model shared by the scripts, the 3D scene, the outline and the museums.

export type Id = string; // "club:arsenal", "comp:uefa-champions-league"
export type ISODate = string; // "2026-12-23"

export interface Fact<T> {
  value: T;
  asOf: ISODate; // when the value was true or, failing that, was checked
  source: string; // URL
  note?: string; // e.g. the counting rule for titles
  alternatives?: { value: T; source: string; note: string }[];
}
/** null means "we know this is missing"; it is listed in docs/data-gaps.md. */
export type Known<T> = Fact<T> | null;

export type Gender = "men" | "women";
export type Confed = "uefa" | "conmebol" | "concacaf" | "caf" | "afc" | "ofc";

interface NodeBase {
  id: Id;
  name: string;
  aliases?: string[];
  parent: Id | null;
  summary: string; // plain sentences with no facts that go stale
  wikidata?: string;
}

export interface GoverningBody extends NodeBase {
  kind: "body";
  members: Known<number>;
  founded: Known<number>;
}
export interface Confederation extends NodeBase {
  kind: "confederation";
  code: Confed;
  region: string;
  members: Known<number>;
  fifaMembers: Known<number>;
}
export interface Association extends NodeBase {
  kind: "association";
  confederation: Confed;
  fifaCode: string;
  topDivision: Known<string>;
  restriction?: Fact<string>; // e.g. shut out of competitions
  depth: "full" | "listed";
}
export interface Competition extends NodeBase {
  kind: "competition";
  scope: "global" | "continental" | "domestic";
  form: "league" | "cup" | "tournament";
  entrants: "clubs" | "national-teams";
  gender: Gender;
  state: "running" | "announced"; // announced: no edition has finished yet
  organiser: Id;
  operator?: string | null; // the body that runs the league, when it is not the association
  country?: Id; // domestic only
  tier?: number; // domestic leagues only
  founded: Known<number>;
  format: Known<string>;
  frequency: Known<string>;
  fieldSize: Known<number>;
  holder: Known<{ name: string; node?: Id; edition: string }>;
  howToQualify: Known<string>;
  movement?: Known<{ up: string; down: string }>;
  continentalSlots?: Known<{ comp: Id; places: number }[]>; // top leagues: places in continental competitions
  reward?: Known<string>; // domestic cups: what the winner earns
  resultStatus?: "settled" | "disputed";
}
export interface Club extends NodeBase {
  kind: "club";
  fullName: Known<string>;
  country: string; // where the club is; Monaco is not a FIFA member, so this is a name and not a node
  leagueCountry: Id; // whose league it plays in
  continental: Confed | null; // whose competitions it can enter
  city: Known<string>;
  founded: Known<number>;
  stadium: Known<{ name: string; capacity: number | null }>;
  colours: Known<string[]>;
  titles: Known<number>;
  rival: Known<{ name: string; node?: Id }>;
}
/** A link across the tree, drawn as an arc when either end is selected. */
export interface Edge {
  type: "qualifies-for" | "plays-in" | "feeds" | "promotes-to" | "relegates-to" | "rival-of" | "represents";
  from: Id;
  to: Id;
  label: string; // how or why, in a few plain words
  season?: string;
  asOf: ISODate;
  source: string;
  derived?: boolean; // follows from a fact on a node, not written by hand
}
export interface StoryStep {
  title: string;
  scene: string; // the picture, one of SCENES in stage/World.tsx
  graphic?: "up" | "up-and-down" | "places";
  text: string;
  focus: Id;
  highlight: Id[];
  open?: boolean; // also show what the focus unfolds into
  source?: string; // when the step states something no card does
}
export interface Story { id: string; title: string; blurb: string; steps: StoryStep[] }

export type AtlasNode = GoverningBody | Confederation | Association | Competition | Club;
export type Kind = AtlasNode["kind"];
