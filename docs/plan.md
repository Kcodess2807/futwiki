# Football Atlas: plan

Status: approved 23 December 2026, with two additions: a 3D museum for every club, and a football look for the whole site.
Scope and facts come from `docs/research.md` (December 2026). Source checks below were run on 23 December 2026.

## 1. What we are building

A static site that explains how world football fits together, from FIFA down to clubs, one level at a time, in a 3D scene with an equivalent 2D outline. Every club also has a 3D museum telling its story.

**The v1 test:** someone who has never watched football understands, within five minutes, how one club plays in a league, a cup and the Champions League in the same season, and how clubs relate to national teams.

**Anti-goals:** a pretty graph that teaches nothing; a screen where the visitor is lost; a number shown without its date or source.

**v1 size:** about 500 nodes.

| Layer | Nodes |
|---|---|
| FIFA, IFAB | 2 |
| Confederations | 6 |
| Competitions, men's and women's | 35 |
| National associations | 211 |
| Leagues (10 × 2) and main cups (10 × 1) | 30 |
| Top-flight clubs | 212 |

The scene is still tested at 5,000 nodes, because your target is "a few thousand" and players come later.

## 2. What the data sources can really supply

This is the main risk in the project, so I measured it.

| Need | Finding | Plan |
|---|---|---|
| Current clubs, 8 countries | openfootball has the exact club count for England, Spain, Germany, Italy, France, Portugal, Netherlands (2026-27) and Brazil (2026) | openfootball decides who is in each league |
| Current clubs, Argentina and USA | No current openfootball file found. Wikidata lists 26 and 31 clubs; the report says 30 and 30 | **Needs another reference** (section 10) |
| League membership on Wikidata | Out of step with the real club count in 8 of 10 leagues (Serie A 22, not 20; Brazil 29, not 20) | Never used for membership |
| Founded, stadium, city | Present for nearly all clubs | Wikidata |
| Stadium capacity | Present for most clubs; can be old or have several values | Wikidata, showing its date |
| Club colours | Present for roughly half | Wikidata, then a neutral fallback |
| League titles | Counting season winners gives Bayern 31; the report says 34 or 35 | Not derivable. **Needs another reference** |
| Main rival | The report found no structured source; my one query also returned nothing | **Needs another reference** |
| The 211 associations | Wikidata returns 252 FIFA "members" | Hand-written list, checked by count |
| Champions League clubs, 2026-27 | No entrants on Wikidata, no openfootball file | Partly derivable from 2025-26 tables (below) |
| Current holders | The report names a holder for about 7 of the 35 competitions | Some from openfootball and Wikidata; the rest **need another reference** |

**Deriving Champions League places.** openfootball's 2025-26 results rebuild the final tables for all seven European countries. The five big-league champions match the report. With the report's access rules (top five associations send four clubs each, plus an extra place for England and Spain), that gives the direct qualifiers from the big five. It does not give clubs that came through qualifying rounds. Derived links will be labelled "qualified by league position".

**The example club is Arsenal.** The report confirms them as 2025-26 English champions, so the league, FA Cup and Champions League story can be told without guessing.

## 3. Data schema

Every sourced value uses one wrapper. `null` means "we know this is missing".

```ts
type Id = string;        // "club:arsenal", "comp:uefa-champions-league"
type ISODate = string;   // "2026-12-23"

interface Fact<T> {
  value: T;
  asOf: ISODate;         // date the value was true or, failing that, was checked
  source: string;        // URL
  note?: string;         // e.g. the counting rule for titles
  alternatives?: { value: T; source: string; note: string }[];  // disputed values
}
type Known<T> = Fact<T> | null;

type Gender = "men" | "women";
type Confed = "uefa" | "conmebol" | "concacaf" | "caf" | "afc" | "ofc";

interface NodeBase {
  id: Id;
  name: string;
  aliases?: string[];    // for search
  parent: Id | null;     // position in the tree
  summary: string;       // two plain sentences, with no facts that go stale
  wikidata?: string;     // QID
}

interface GoverningBody extends NodeBase {
  kind: "body";
  members: Known<number>;
  founded: Known<number>;
}
interface Confederation extends NodeBase {
  kind: "confederation";
  code: Confed;
  members: Known<number>;       // all members
  fifaMembers: Known<number>;   // those also in FIFA
}
interface Association extends NodeBase {
  kind: "association";
  confederation: Confed;
  fifaCode: string;
  topDivision: Known<string>;
  status: Known<"active" | "suspended">;
  depth: "full" | "listed";     // "full" for the ten deep countries
}
interface Competition extends NodeBase {
  kind: "competition";
  scope: "global" | "continental" | "domestic";
  form: "league" | "cup" | "tournament";
  entrants: "clubs" | "national-teams";
  gender: Gender;
  organiser: Id;                // body, confederation, association or operator
  country?: Id;                 // domestic only: the association
  tier?: number;                // domestic leagues only
  format: Known<string>;
  frequency: Known<string>;
  fieldSize: Known<number>;
  holder: Known<{ name: string; node?: Id; edition: string }>;
  howToQualify: Known<string>;
  movement?: Known<{ up: string; down: string }>;  // promotion and relegation
  resultStatus?: "settled" | "disputed";           // 2025 Africa Cup of Nations
}
interface Club extends NodeBase {
  kind: "club";
  fullName: Known<string>;
  country: Id;                  // where the club is
  leagueCountry: Id;            // whose league it plays in
  continental: Confed | null;   // whose competitions it can enter
  city: Known<string>;
  founded: Known<number>;
  stadium: Known<{ name: string; capacity: number | null }>;
  colours: Known<string[]>;     // hex
  titles: Known<number>;        // note is required: the counting rule
  rival: Known<{ name: string; node?: Id }>;
}
type AtlasNode =
  GoverningBody | Confederation | Association | Competition | Club;

// Separate entity types that are not scene nodes in v1
interface Operator { id: Id; kind: "operator"; name: string; country: Id; runs: Id[]; source: string }
interface Person   { id: Id; kind: "person"; name: string }   // reserved for squads

interface Edge {
  type: "plays-in" | "qualifies-for" | "feeds" | "promotes-to"
      | "relegates-to" | "rival-of" | "represents";
  from: Id;
  to: Id;
  season?: string;
  label: string;                // "Top 5 finish"
  asOf: ISODate;
  source: string;
  derived?: boolean;            // calculated, not stated by a source
}

interface Museum {              // data/museums/<club>.json, loaded on demand
  club: Id;
  backstory: Exhibit[];         // how and why the club began
  glory: (Exhibit & { from: number; to: number; trophies: string[] })[];
  rivalries: Id[];              // shared records, so both museums agree
}
interface Exhibit { title: string; text: string; source: string; asOf: ISODate }

interface Rivalry {             // data/rivalries.json, one record per pair
  id: Id;                       // "rivalry:north-london-derby"
  name: string;
  clubs: [Id, Id];
  origin: ("same-city" | "class" | "religion" | "politics" | "region" | "title-race" | "breakaway")[];
  story: Exhibit[];
  record: Known<{ wins: [number, number]; draws: number }>;  // note is required: which matches count
}

interface Story {
  id: string;
  title: string;
  steps: { text: string; focus: Id; highlight: Id[]; edges: Edge["type"][] }[];
}
```

Notes:

- **Three country fields.** Monaco is the obvious case. MLS also has Canadian clubs, so this matters in v1.
- **National teams** are not separate nodes. An association runs its national teams, and `represents` arcs link it to the World Cup and its continental championship.
- **Operators** appear on the league card ("Run by"). A separate scene level would add a click that teaches a newcomer little.
- **Players later:** `squads/<club>.json`, loaded when a club is selected. The bottom level of the scene is reserved for them. Nothing else is built for this now.

### Files

```
docs/research.md  plan.md  data-gaps.md (generated)
data/             hand-written JSON: bodies, confederations, associations,
                  competitions, operators, leagues, clubs, edges, stories, learn
data/pulled/      committed output from Wikidata and openfootball
scripts/          pull-wikidata.ts  pull-openfootball.ts  build-graph.ts  validate.ts
src/generated/    graph.json: nodes, edges, positions and camera views
src/              the app
```

Hand-written values override pulled ones. A small table maps openfootball club names to Wikidata IDs. `npm run build` never touches the network; only the two `pull` scripts do. Node 24 runs TypeScript directly, so the scripts need no extra tooling.

### Validation (fails the build)

- Every `parent`, edge, organiser, rival and story reference exists; the tree has no cycles and no orphans.
- Required fields are present. Every fact has a valid `asOf` and a `source` URL.
- Every title count has a counting-rule note.
- Exactly 211 associations. Confederation totals match the report (UEFA 55, CAF 54 plus two associates, AFC 47, CONCACAF 41, OFC 13, CONMEBOL 10), with the 11 non-FIFA members accounted for.
- Each top flight has the expected number of clubs.
- Summaries contain no years, so stale claims cannot hide in prose.
- Every museum exhibit has a source. Every rivalry names two existing clubs, and its record states which matches count.

It also writes `docs/data-gaps.md` from every `null`, so that list cannot drift from the data.

## 4. Layout and scene

Positions are computed by `build-graph.ts`. The same input always gives the same output.

**Height is rank in the structure:**

| Height | What sits there |
|---|---|
| 60 | FIFA, with IFAB beside it |
| 52 | Global competitions |
| 45 | Confederations |
| 38 | Continental competitions |
| 28 | National associations |
| 18 / 14 | Top league and cup / second tier |
| 6 | Clubs |
| 0 | Reserved for players |

**This is why it is 3D:** a club qualifying for the Champions League is an arc that climbs, and relegation is an arc that falls. "Up" always means closer to the global game.

**Horizontal position is geography:**

- Confederations sit roughly where they are on a world map (UEFA north, CAF south of it, CONCACAF north-west, and so on).
- Associations form a disc under their confederation. The ten deep countries sit on its outer ring with extra room, so their club clusters never overlap.
- Clubs form rings under their league.

### Approaches considered

| Approach | Trade-off |
|---|---|
| **One scene, fixed positions, nodes unfold from their parent (chosen)** | Places never move, so visitors build a mental map. The build script must prevent overlaps |
| A separate scene for each level | Simpler, but the camera cuts and arcs across levels become impossible |
| Live force layout | You ruled it out, and positions would change between visits |

### What is visible

One pure function, `visibleSet(selectedId)`, returns: the selected node, its ancestors, its siblings (dimmed), its children, and the far ends of its arcs. Everything else shrinks into its parent. Both views and the stories use it, and it has its own test.

### Rendering

- One instanced mesh per shape. Shape shows the kind of node, so colour is never the only signal.
- Labels are HTML, at a constant readable size, for at most about 40 nodes near the camera. A label that would overlap a more important one is hidden.
- Each node has a precomputed camera view. drei's `CameraControls` handles the eased flight and lets the visitor orbit.
- With `prefers-reduced-motion`, flights become a short fade.
- Clubs are drawn in their colours with a generated monogram. No crests, logos or photos.

## 5. Club museums

A club's card offers "Enter the museum". It opens a real hall (a 360° photograph, see `docs/assets.md`) with one exhibit at a time and a guide's text beside it. Four rooms, always in this order:

| Room | Question it answers | What stands there |
|---|---|---|
| Backstory | Where did this club come from? | Its shirt in a glass case, beside a board with the year and the city |
| Glory days | When were they great? | One stop per era: a cup for every trophy won, each with its name and year |
| Rivals | Who do they hate, and why? | The two shirts facing each other, with the head-to-head between them where it is known |
| Connections | Who are they tied to? | The shirts of the other clubs in town, then a cup for every competition of this season. Buttons lead to those clubs' museums |

- **Two depths, always labelled.** All 212 clubs have a museum. 24 have hand-written stories (`data/museums.json`); the others get a short tour built from the club's facts, and say so.
- Rivalries live in `data/rivalries.json` and are shared, so both museums tell the same record, each from its own side.
- Cups and shirts are generic shapes, not copies. No club crests, no portraits. People appear by name only.
- URL: `#/museum/club:arsenal/3` (the third stop).

## 6. Interface

- **Breadcrumb**, always visible: `World › UEFA › England › Premier League › Arsenal`. "World" returns to the overview, as does `Esc`.
- **Info card:** two-sentence explanation, key facts with "as of" dates and source links, then connected nodes. Side panel on desktop, bottom sheet on phones. Missing facts say "Not verified yet".
- **Outline view:** the same tree as nested expandable lists with the same card. It opens by itself when 3D is not available and is one tap away everywhere.
- **Search:** ignores accents and matches aliases ("Bayern", "Munchen").
- **URLs:** `#/node/club:arsenal`, `#/story/club-season/3`, `#/learn/offside`. Hash URLs work on any static host with no server rules.
- **State:** one Zustand store holding the selected node, story step and view. The URL and both views follow it.

**Look: the whole game on one planet.** The user approved the pictures in `docs/design/planet` on 23 December 2026. It replaces the photo journey and the plain list pages.

- One real Earth (NASA, by day and by night). Every country and club is a beam of light where it really is (`data/places.json`, Wikidata). `src/planet/views.ts` says what each place shows; `src/planet/Planet.tsx` draws it.
- One camera flies between world, continent, country, league, competition and club. Drag turns, the wheel or two fingers zoom, and zooming on goes in or out one level. The names on the map are real buttons.
- Lines on the map are always real links: rivalries, or the clubs of a competition reaching for its last winner.
- A club with a good free photograph opens on its own ground (`src/stage/Ground.tsx`), in relief, with its name standing in it. The others open on the map in their colours. No American-football or baseball pictures for shared grounds.
- Six countries and a few competitions have a real player or trophy in front of their place.
- The three stories keep their full-screen photographs, one scene per step.
- The list is the fallback for screen readers and for devices without 3D, and one button away for everyone.
- A museum (`src/stage/Hall.tsx`) is one long dark hall with a mirror for a floor and lines of light in the club's colour. Each stop of the tour is a station; scrolling, swiping or the arrow keys walk to the next. Trophies are real photographs only where the real one already looked like that at the time.
- "How the game works" (`src/stage/Pitch.tsx`) is a pitch drawn in light. The same 22 players walk to new places for every topic. Without 3D, plain drawings take over.

## 7. Guided stories

| Story | Idea | Route |
|---|---|---|
| How a club season works | One club, three competitions, one season | Arsenal → Premier League → FA Cup → Champions League → season calendar |
| How you reach the Champions League | Places are earned the season before | League table → country ranking → number of places → league phase → what the winner gets next |
| Club versus country | Players have two teams | Bukayo Saka: Arsenal → England → Euro → World Cup → release windows → both shirts |

Each has five to seven steps of one or two sentences. The landing page offers "How a club season works" as the suggested start, because it answers the v1 test directly.

## 8. Milestones

Each ends with a site or command that runs, a look at it on desktop and at 390 px width, and a plain report of what works, what is rough and what was skipped.

1. **Data foundation.** Git repository, schema, governance and competition data, `validate.ts`, generated gap list.
   *Done when* validation passes, and deliberately broken data makes it fail.
2. **Scene.** Landing view, unfold and fly, info cards, breadcrumb, back to overview.
   *Done when* you can go World → UEFA → Champions League and back without getting lost.
3. **Associations and ten countries.** Pull scripts, 211 associations, leagues, cups, 212 clubs.
   *Done when* counts validate and no club clusters overlap.
4. **Arcs and stories.**
   *Done when* all three stories play from start to finish. **This is the point to try it on a real newcomer.**
5. **Club museums.** The four rooms, 24 hand-written museums and their shared rivalries, built-from-facts museums for the rest.
   *Done when* you can go from Arsenal to Tottenham through the rivalry room and back to the atlas.
6. **Learn section, search, outline, URLs.**
   *Done when* every node can be reached by keyboard alone and by link.
7. **Performance, mobile, accessibility.**
   *Done when* a 5,000-node stress scene has been measured, along with a keyboard and screen-reader pass.

**Limits on what I can verify:** I can measure frame rate on this computer and emulate a phone's screen size. Emulation does not show real phone speed, so that needs a check on your phone in milestone 7.

## 9. Decisions I made for you

Say so if any of these is wrong.

- **"Current season"** means 2026-27 in Europe, and the 2026 season in Brazil, Argentina and the USA.
- **Phones open in 3D**, with the outline one tap away. If milestone 7 shows it is poor on phones, the outline becomes the default there.
- **No sub-regional federations** (the report's 14 zones) in v1. They are not in your scope list and add a level a newcomer does not need.
- **Second tiers have a league card but no club nodes**, since you asked for top-flight clubs only.
- **Women's football:** international and continental competitions only. The ten-country depth is men's leagues, and the site will say so.

## 10. Reference sources

Approved 23 December 2026: Wikipedia and official competition or club sites may be used to look up individual facts. Text is written in our own words and each fact links its source. No copied text, bulk scraping or images. Wikidata and openfootball stay the only sources of pulled data.

The "needs another reference" rows in section 2 are filled this way.

### Where a newer fact replaces the report

- **2025 Africa Cup of Nations.** The report found no outcome for Senegal's appeal. The Court of Arbitration for Sport ruled for Senegal on 24 November 2026, so Senegal is the holder and the dispute is kept as a note ([source](https://en.wikipedia.org/wiki/2025_Africa_Cup_of_Nations)).
