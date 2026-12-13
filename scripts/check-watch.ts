// Unit checks for src/lib/watchRules.ts
import assert from "node:assert/strict";
import { DEFAULT_RULES, evaluate, nextState, rulesFrom, type WatchState } from "../src/lib/watchRules";

const t0 = new Date("2026-12-13T12:00:00Z");
const later = (min: number) => new Date(t0.getTime() + min * 60_000);
const base: WatchState = { symbol: "AVA", level: "Caution", headline: "x", top10: 70, sellPct: 40, poolUsd: 100_000, poolRef: 100_000, holderTrend: 1 };
const all = { ...DEFAULT_RULES, holders: true };

// first check: baseline, no alerts
assert.equal(evaluate(all, null, base, {}, t0).alerts.length, 0);

// verdict change + top10 crossing + sells crossing
let r = evaluate(all, base, { ...base, level: "High risk", top10: 76, sellPct: 70 }, {}, t0);
assert.deepEqual(r.alerts.map((a) => a.rule).sort(), ["sells", "top10", "verdict"]);
assert.match(r.alerts.find((a) => a.rule === "verdict")!.title, /AVA · verdict now High risk/);

// staying above the line doesn't fire again
const after = { ...base, level: "High risk" as const, top10: 76, sellPct: 70 };
assert.equal(evaluate(all, after, { ...after, top10: 80, sellPct: 90 }, r.lastNotified, later(15)).alerts.length, 0);

// cooldown: verdict flips back within 6h → no alert; after 6h → alert
assert.equal(evaluate(all, after, { ...after, level: "Caution" }, r.lastNotified, later(60)).alerts.length, 0);
assert.equal(evaluate(all, after, { ...after, level: "Caution" }, r.lastNotified, later(6 * 60 + 1)).alerts.length, 1);

// rule switched off
assert.equal(evaluate({ ...all, verdict: false }, base, { ...base, level: "High risk" }, {}, t0).alerts.length, 0);

// slow pool bleed: 100k → 85k → 69k fires on the second step, then poolRef resets
let s1 = nextState(base, { ...base, poolUsd: 85_000 });
assert.equal(s1.poolRef, 100_000);
r = evaluate(all, base, s1, {}, t0);
assert.equal(r.alerts.length, 0);
const s2 = nextState(r.state, { ...base, poolUsd: 69_000 });
r = evaluate(all, r.state, s2, {}, later(15));
assert.deepEqual(r.alerts.map((a) => a.rule), ["pool"]);
assert.equal(r.state.poolRef, 69_000);
s1 = nextState(r.state, { ...base, poolUsd: 120_000 });
assert.equal(s1.poolRef, 120_000);

// holders off by default, on when chosen
assert.equal(evaluate(DEFAULT_RULES, base, { ...base, holderTrend: -12 }, {}, t0).alerts.length, 0);
assert.equal(evaluate(all, base, { ...base, holderTrend: -12 }, {}, t0).alerts[0].rule, "holders");

// stored rules: unknown keys dropped, missing keys default
assert.deepEqual(rulesFrom({ verdict: false, junk: 1 }), { ...DEFAULT_RULES, verdict: false });
console.log("✓ watch rules: baseline, crossings, cooldown, switches, pool bleed, defaults");
