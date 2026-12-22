import assert from "node:assert/strict";
import { test } from "node:test";
import { ink, monogram } from "../src/club.ts";
import { clubs } from "./clubs.ts";

test("monograms are short and drawn from the name", () => {
  assert.equal(monogram("Manchester United"), "MU");
  assert.equal(monogram("Arsenal"), "ARS");
  assert.equal(monogram("PSV Eindhoven"), "PSV");
  for (const c of clubs()) assert.match(monogram(c.name), /^[A-Z0-9]{2,4}$/, c.name);
});
test("lettering stays readable on every club colour", () => {
  const lum = (h: string) => { const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  for (const c of clubs()) {
    const hex = c.colours?.value[0];
    if (!hex) continue;
    const [a, b] = [lum(hex), lum(ink(hex))].sort((x, y) => y - x);
    assert.ok((a + 0.05) / (b + 0.05) >= 3, `${c.name} ${hex}`);
  }
});
