// Tests for the Dead Threads cloth. Offline. Run: npx tsx scripts/zb/check-cloth.ts [folder to save sample PNGs in]
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { Resvg } from "@resvg/resvg-js";
import { IRIS, KENTE, renderCloth, weaveOf, type ClothData } from "../../src/lib/zb/cloth";
import { KNOWN_TOKENS, PUBLISHED_PAIRS } from "../../src/lib/zb/proven";

// Set when the look is approved. A change here means every published cloth changes too.
const GOLDEN = "d32ff90355a3d548";
let passed = 0;
const test = (name: string, run: () => void) => { run(); passed++; console.log(`✓ ${name}`); };
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const tokens = KNOWN_TOKENS.map((t) => t.token), published = [...PUBLISHED_PAIRS].map((p) => p.split(":") as [string, string]);
const [takeA, takeB] = KNOWN_TOKENS.filter((t) => t.name.includes("TAKE")).map((t) => t.token);
const before: ClothData = { tokens, links: published, credits: ["HeroWorld case first published by ISACA in 2022."] };
const after: ClothData = { ...before, links: [...published, [takeA, takeB]] };

test("same data, same cloth, whatever order or capitals it comes in", () => {
  const upper = (a: string) => "0x" + a.slice(2).toUpperCase();
  assert.equal(renderCloth(after), renderCloth({ ...after, tokens: [...tokens].reverse().map(upper), links: [...after.links, ...after.links].reverse().map(([a, b]) => [upper(b), a]) }));
});
test("the cloth hasn't changed since it was approved", () => assert.equal(sha(renderCloth(after)).slice(0, 16), GOLDEN));
test("a link turns both threads dark, and only those", () => {
  assert.deepEqual([...weaveOf(before).dark].sort(), published.flat().sort());
  assert.deepEqual([...weaveOf(after).dark].filter((t) => !weaveOf(before).dark.has(t)).sort(), [takeA, takeB].sort());
  assert.notEqual(renderCloth(before), renderCloth(after));
});
test("a proven link is red in both looks, never green", () => {
  assert.equal(IRIS.knot, KENTE.knot);
  assert.ok(renderCloth(after, IRIS).includes(`fill="${KENTE.knot}"`));
});
test("a linked token that wasn't listed gets its own thread", () => assert.equal(weaveOf({ tokens: [takeA], links: [[takeA, takeB]] }).tokens.length, 2));
test("only addresses get in", () => {
  for (const bad of ["<script>", "0x12", "utest1abc", ""]) assert.throws(() => renderCloth({ tokens: [bad], links: [] }));
  assert.throws(() => renderCloth({ tokens: [], links: [[takeA, takeA]] }));
});
const many = Array.from({ length: 200 }, (_, i) => "0x" + sha(String(i)).slice(0, 40));
const sizes: Record<string, ClothData> = { before, after, empty: { tokens: [], links: [] }, many: { tokens: many, links: many.slice(1, 61).map((t, i) => [many[i % 9], t] as const).filter(([a, b]) => a !== b) } };
test("draws from 0 to 200 tokens", () => {
  for (const [name, data] of Object.entries(sizes)) {
    const svg = renderCloth(data); assert.ok(!/NaN|Infinity|undefined/.test(svg), name);
    const png = new Resvg(svg, { font: { fontFiles: ["DejaVuSans.ttf", "DejaVuSerif-Bold.ttf"].map((x) => `fonts/${x}`), loadSystemFonts: false, defaultFontFamily: "DejaVu Sans" } }).render().asPng();
    assert.ok(png.length > 5_000, name);
    if (process.argv[2]) writeFileSync(path.join(process.argv[2], `cloth-${name}.png`), png);
  }
});
console.log(`\n${passed} passed`);
