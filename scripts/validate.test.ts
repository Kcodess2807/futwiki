// Breaks good data on purpose: each break must be caught.
import assert from "node:assert/strict";
import { test } from "node:test";
import { loadNodes, validate } from "./validate.ts";

const good = loadNodes();
const broken = (id: string, change: (n: any) => void) => {
  const copy = structuredClone(good);
  const node = copy.find((n) => n.id === id);
  assert.ok(node, `${id} exists`);
  change(node);
  return validate(copy).errors.join("\n");
};
const WC = "comp:fifa-world-cup";

test("committed data is valid", () => assert.deepEqual(validate(good).errors, []));
test("broken parent", () => assert.match(broken(WC, (n) => (n.parent = "body:nope")), /parent points to missing node/));
test("broken organiser", () => assert.match(broken(WC, (n) => (n.organiser = "body:nope")), /organiser points to missing/));
test("parent loop", () => assert.match(broken("body:fifa", (n) => (n.parent = "conf:uefa")), /loops/));
test("missing required field", () => assert.match(broken(WC, (n) => delete n.gender), /missing gender/));
test("missing fact", () => assert.match(broken(WC, (n) => delete n.format), /missing format/));
test("missing asOf", () => assert.match(broken(WC, (n) => delete n.holder.asOf), /holder has no valid asOf/));
test("impossible date", () => assert.match(broken(WC, (n) => (n.holder.asOf = "2026-02-31")), /asOf/));
test("missing source", () => assert.match(broken(WC, (n) => delete n.holder.source), /holder has no valid source/));
test("year in summary", () => assert.match(broken(WC, (n) => (n.summary = "Spain won in 2026.")), /contains a year/));
test("wrong member count", () => assert.match(broken("conf:uefa", (n) => (n.members.value = 54)), /report says 55/));
test("null is a gap, not an error", () => {
  const copy = structuredClone(good);
  (copy.find((n) => n.id === WC) as any).format = null;
  const r = validate(copy);
  assert.deepEqual(r.errors, []);
  assert.ok(r.gaps.some((g) => g.id === WC && g.field === "format"));
});
