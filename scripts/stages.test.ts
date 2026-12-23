import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";

// The moving parts of the journey, taken from the source without its page imports.
const src = readFileSync(new URL("../src/stage/stages.ts", import.meta.url), "utf8").split("\n").filter((l) => !/^(import|export const (stageOf|open|fact|STAGES)\b|  \{ id|\];)/.test(l)).join("\n");
const { pos, glide, between, coverAt } = await import("data:text/javascript," + encodeURIComponent(stripTypeScriptTypes(src)));

test("the camera starts gently, never overshoots and arrives", () => {
  Object.assign(pos, { p: 0, target: 1, v: 0 });
  let last = 0, steps: number[] = [];
  for (let i = 0; i < 240; i++) { glide(1 / 60); assert.ok(pos.p >= last - 1e-9 && pos.p <= 1 + 1e-9, `went back or past at ${pos.p}`); steps.push(pos.p - last); last = pos.p; }
  assert.equal(pos.p, 1);
  assert.ok(steps[0] < Math.max(...steps) / 2, "the first step is among the smallest");
});
test("the cut between two scenes is always covered", () => {
  for (const p of [0.499, 0.501, 1.499, 2.501]) assert.ok(coverAt(between(p).out) > 0.99);
  assert.equal(coverAt(between(1).out), 0);
});
