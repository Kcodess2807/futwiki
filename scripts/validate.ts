// Fails the build on broken data, and regenerates docs/data-gaps.md from every null fact.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import type { AtlasNode, Edge, Kind, Story } from "../src/types.ts";
import type { Museum, Rivalry } from "../src/museum.ts";
import { clubs } from "./clubs.ts";
import { loadEdges, loadStories } from "./edges.ts";

const NODE_FILES = ["bodies", "confederations", "competitions", "associations", "leagues"];

const TEXT: Record<Kind, string[]> = {
  body: [],
  confederation: ["code", "region"],
  association: ["confederation", "fifaCode", "depth"],
  competition: ["scope", "form", "entrants", "gender", "state", "organiser"],
  club: ["country", "leagueCountry"],
};
const FACTS: Record<Kind, string[]> = {
  body: ["members", "founded"],
  confederation: ["members", "fifaMembers"],
  association: ["topDivision"],
  competition: ["founded", "format", "frequency", "fieldSize", "holder", "howToQualify"],
  club: ["fullName", "city", "founded", "stadium", "colours", "titles", "rival"],
};
// From docs/research.md: 222 confederation members, 211 of them in FIFA.
const CONFED_MEMBERS: Record<string, number> = { uefa: 55, caf: 56, afc: 47, concacaf: 41, ofc: 13, conmebol: 10 };

export interface Gap { id: string; name: string; field: string }

const isDate = (s: unknown) =>
  typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s);
const isUrl = (s: unknown) => typeof s === "string" && /^https:\/\/\S+$/.test(s) && URL.canParse(s);

export function validate(nodes: AtlasNode[]): { errors: string[]; gaps: Gap[] } {
  const errors: string[] = [];
  const gaps: Gap[] = [];
  const byId = new Map<string, AtlasNode>();
  for (const n of nodes) {
    if (byId.has(n.id)) errors.push(`${n.id}: duplicate id`);
    byId.set(n.id, n);
  }

  for (const n of nodes) {
    const rec = n as unknown as Record<string, any>;
    const bad = (msg: string) => errors.push(`${n.id}: ${msg}`);
    if (!(n.kind in FACTS)) { bad(`unknown kind "${n.kind}"`); continue; }

    for (const f of ["id", "name", "summary", ...TEXT[n.kind]])
      if (typeof rec[f] !== "string" || !rec[f].trim()) bad(`missing ${f}`);
    if (/\b(1[89]|20)\d\d\b/.test(n.summary ?? "")) bad("summary contains a year; move it to a dated fact");

    const facts = [...FACTS[n.kind]];
    if (n.kind === "competition" && n.scope === "domestic" && n.form === "league") facts.push("movement");
    if (n.kind === "competition" && n.scope === "domestic" && n.form === "cup") facts.push("reward");
    if (rec.restriction) facts.push("restriction");
    for (const f of facts) {
      const fact = rec[f];
      if (fact === undefined) { bad(`missing ${f} (use null if unknown)`); continue; }
      if (fact === null) {
        const notApplicable = f === "holder" && rec.state === "announced";
        if (!notApplicable) gaps.push({ id: n.id, name: n.name, field: f });
        continue;
      }
      if (fact.value === undefined || fact.value === null || fact.value === "") bad(`${f} has no value`);
      if (!isDate(fact.asOf)) bad(`${f} has no valid asOf date`);
      if (!isUrl(fact.source)) bad(`${f} has no valid source URL`);
      for (const a of fact.alternatives ?? [])
        if (!isUrl(a.source) || !a.note) bad(`${f} has an alternative without a source and note`);
    }
    if (n.kind === "club" && n.titles && !n.titles.note) bad("titles needs a note with the counting rule");
    if (n.kind === "competition" && n.resultStatus === "disputed" && !n.holder?.note) bad("disputed holder needs a note");

    const refs: [string, unknown][] = [
      ["parent", n.parent], ["organiser", rec.organiser], ["country", n.kind === "competition" ? rec.country : null],
      ["leagueCountry", rec.leagueCountry], ["holder", rec.holder?.value?.node], ["rival", rec.rival?.value?.node],
    ];
    for (const [f, ref] of refs) if (ref != null && !byId.has(ref as string)) bad(`${f} points to missing node "${ref}"`);
    if (n.parent === undefined || (n.parent === null && n.kind !== "body")) bad("only governing bodies may have no parent");

    const seen = new Set([n.id]);
    for (let p = n.parent; p; p = byId.get(p)?.parent ?? null) {
      if (seen.has(p)) { bad("parent chain loops"); break; }
      seen.add(p);
    }
  }

  const confeds = nodes.filter((n) => n.kind === "confederation");
  if (confeds.length !== 6) errors.push(`expected 6 confederations, found ${confeds.length}`);
  for (const c of confeds)
    if (c.members && c.members.value !== CONFED_MEMBERS[c.code])
      errors.push(`${c.id}: ${c.members.value} members, the report says ${CONFED_MEMBERS[c.code]}`);
  const inFifa = confeds.reduce((sum, c) => sum + (c.fifaMembers?.value ?? 0), 0);
  if (inFifa !== 211) errors.push(`confederations' FIFA members add up to ${inFifa}, not 211`);

  const assocs = nodes.filter((n) => n.kind === "association");
  if (assocs.length) { // added in milestone 3
    if (assocs.length !== 211) errors.push(`expected 211 associations, found ${assocs.length}`);
    for (const c of confeds) {
      const got = assocs.filter((a) => a.confederation === c.code).length;
      if (c.fifaMembers && got !== c.fifaMembers.value) errors.push(`${c.id}: ${got} associations, expected ${c.fifaMembers.value}`);
    }
  }

  // Every top flight holds as many clubs as its own card says.
  for (const l of nodes)
    if (l.kind === "competition" && l.tier === 1) {
      const got = nodes.filter((n) => n.kind === "club" && n.parent === l.id).length;
      if (got !== l.fieldSize?.value) errors.push(`${l.id}: ${got} clubs, expected ${l.fieldSize?.value}`);
    }
  return { errors, gaps };
}

export function validateLinks(nodes: AtlasNode[], edges: Edge[], stories: Story[]): string[] {
  const ids = new Set(nodes.map((n) => n.id)), errors: string[] = [], seen = new Set<string>();
  for (const e of edges) {
    const at = `${e.type} ${e.from} -> ${e.to}`;
    for (const id of [e.from, e.to]) if (!ids.has(id)) errors.push(`${at}: no node "${id}"`);
    if (!e.label || !isDate(e.asOf) || !isUrl(e.source)) errors.push(`${at}: needs a label, asOf and source`);
    if (seen.has(at)) errors.push(`${at}: listed twice`);
    seen.add(at);
  }
  for (const s of stories)
    s.steps.forEach((step, i) => {
      for (const id of [step.focus, ...step.highlight]) if (!ids.has(id)) errors.push(`story ${s.id} step ${i + 1}: no node "${id}"`);
      if (/\b(18|19|20)\d\d\b/.test(step.text)) errors.push(`story ${s.id} step ${i + 1}: a year in the text will go stale`);
    });
  return errors;
}

type Flags = { asOf: string; unsure: Record<string, string>; flags: Record<string, { at: number; shape: number; source: string }> };
type Marks = Record<string, { file: string; licence: string | null; source: string; asOf: string }>;
/** Flags and logos are dated outside material too: each needs its source, and each logo its file and licence. */
export function validateMarks(nodes: AtlasNode[], flags: Flags, marks: Marks, has: (file: string) => boolean): { errors: string[]; gaps: Gap[] } {
  const errors: string[] = [], gaps: Gap[] = [], ids = new Set(nodes.map((n) => n.id));
  const members = nodes.filter((n) => n.kind === "association");
  if (!isDate(flags.asOf)) errors.push("flags: needs asOf");
  for (const [code, f] of Object.entries(flags.flags)) {
    if (!members.some((m) => m.fifaCode === code)) errors.push(`flags: no association with code "${code}"`);
    if (!isUrl(f.source)) errors.push(`flags: ${code} needs a source`);
  }
  for (const m of members) if (!flags.flags[m.fifaCode]) gaps.push({ id: m.id, name: m.name, field: "flag" });
  for (const [id, m] of Object.entries(marks)) {
    if (!ids.has(id)) errors.push(`marks: no node "${id}"`);
    if (!isDate(m.asOf) || !isUrl(m.source)) errors.push(`marks: ${id} needs asOf and source`);
    if (!m.licence) errors.push(`marks: ${id} has no recorded licence`);
    if (!has(m.file)) errors.push(`marks: ${id} points at a missing file ${m.file}`);
  }
  return { errors, gaps };
}

/** Museum stories and rivalries: known clubs, a source and a date on each, trophies that carry the year they were won. */
export function validateMuseums(nodes: AtlasNode[], museums: Museum[], rivalries: Rivalry[]): string[] {
  const errors: string[] = [], clubs = new Set(nodes.filter((n) => n.kind === "club").map((n) => n.id));
  for (const m of museums) {
    if (!clubs.has(m.club)) errors.push(`museum: no club "${m.club}"`);
    if (!isDate(m.asOf) || !isUrl(m.source)) errors.push(`museum ${m.club}: needs asOf and source`);
    for (const s of [...m.backstory, ...m.glory]) if (!s.title || !s.text) errors.push(`museum ${m.club}: a story without a title or text`);
    for (const g of m.glory) {
      if (!(g.from <= g.to)) errors.push(`museum ${m.club}: "${g.title}" ends before it starts`);
      for (const t of g.trophies) { const y = Number(t.match(/\d{4}/)?.[0]); if (!(y >= g.from - 1 && y <= g.to + 1)) errors.push(`museum ${m.club}: "${t}" lies outside "${g.title}"`); }
    }
  }
  for (const r of rivalries) {
    if (!r.clubs.some((c) => clubs.has(c))) errors.push(`rivalry ${r.id}: neither club is in the atlas`);
    for (const c of r.clubs) if (c.startsWith("club:") && !clubs.has(c)) errors.push(`rivalry ${r.id}: no club "${c}"`);
    if (!isDate(r.asOf) || !isUrl(r.source)) errors.push(`rivalry ${r.id}: needs asOf and source`);
    if (r.record && (!isDate(r.record.asOf) || !isUrl(r.record.source) || !r.record.note)) errors.push(`rivalry ${r.id}: the record needs asOf, source and a note on what it counts`);
  }
  return errors;
}

export function loadNodes(): AtlasNode[] {
  return NODE_FILES.flatMap((f) => {
    const url = new URL(`../data/${f}.json`, import.meta.url);
    return existsSync(url) ? JSON.parse(readFileSync(url, "utf8")) : [];
  }).concat(clubs());
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const nodes = loadNodes();
  const { errors, gaps } = validate(nodes);
  errors.push(...validateLinks(nodes, loadEdges(nodes), loadStories()));
  const read = (f: string) => JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url), "utf8"));
  const outside = validateMarks(nodes, read("flags"), read("marks"), (f) => existsSync(new URL(`../public/${f}`, import.meta.url)));
  errors.push(...outside.errors, ...validateMuseums(nodes, read("museums"), read("rivalries")));
  const map = read("places") as { asOf: string; source: string; places: Record<string, { at: number[]; item: string }> };
  if (!isDate(map.asOf) || !isUrl(map.source)) errors.push("places: needs asOf and source");
  for (const [id, p] of Object.entries(map.places)) if (!nodes.some((n) => n.id === id) || !/^Q\d+$/.test(p.item) || !(Math.abs(p.at[0]) <= 180 && Math.abs(p.at[1]) <= 90)) errors.push(`places: ${id} is unknown, off the map or has no Wikidata item`);
  for (const n of nodes) if ((n.kind === "association" || n.kind === "club") && !map.places[n.id]) errors.push(`places: ${n.id} is not on the map`);
  for (const [key, p] of Object.entries(read("glory") as Record<string, Record<string, string>>)) { const [club, n] = key.split("/"); if (!(read("museums") as { club: string; glory: unknown[] }[]).find((m) => m.club === club)?.glory[+n] || !p.shows || !p.author || !p.licence || !isDate(p.asOf) || !isUrl(p.source) || !existsSync(new URL(`../public/photos/${p.file}.webp`, import.meta.url))) errors.push(`glory photo ${key}: needs a known story, its file, shows, author, licence, source and asOf`); }
  for (const [id, p] of Object.entries(read("grounds") as Record<string, Record<string, string>>)) if (!nodes.some((n) => n.id === id && n.kind === "club") || !p.author || !p.licence || !isDate(p.asOf) || !isUrl(p.source) || !["", "-depth"].every((x) => existsSync(new URL(`../public/photos/grounds/${p.file}${x}.webp`, import.meta.url)))) errors.push(`ground photo ${id}: needs a known club, its two files, author, licence, source and asOf`);
  for (const p of read("photos") as Record<string, string>[]) if (!p.author || !p.licence || !p.changes || !isDate(p.asOf) || !isUrl(p.source) || !existsSync(new URL(`../public/photos/${p.id}.webp`, import.meta.url))) errors.push(`photo ${p.id}: needs its file, author, licence, source, changes and asOf`);
  for (const t of read("learn") as { id: string; asOf: string; sources: string[]; story?: string; text: string[] }[]) {
    if (!isDate(t.asOf) || !t.sources.length || !t.sources.every(isUrl)) errors.push(`learn ${t.id}: needs asOf and sources`);
    if (!t.text.length || (t.story && !loadStories().some((s) => s.id === t.story))) errors.push(`learn ${t.id}: no text, or an unknown story`);
  } gaps.push(...outside.gaps);
  for (const e of errors) console.error(`✗ ${e}`);
  const rows = gaps.map((g) => `| ${g.name} | \`${g.id}\` | ${g.field} |`).join("\n");
  writeFileSync(
    new URL("../docs/data-gaps.md", import.meta.url),
    `# Data gaps\n\nGenerated by \`npm run validate\`. Do not edit by hand.\n\n` +
      (gaps.length ? `${gaps.length} facts are missing.\n\n| Name | Id | Missing |\n|---|---|---|\n${rows}\n` : "No facts are missing.\n"),
  );
  console.log(`${nodes.length} nodes, ${errors.length} errors, ${gaps.length} gaps`);
  if (errors.length) process.exit(1);
}
