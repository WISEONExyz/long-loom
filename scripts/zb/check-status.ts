// Tests for the /bnb page's rules. Offline, on saved chain data. Run: npx tsx scripts/zb/check-status.ts
import assert from "node:assert/strict";
import { findBnbAddress } from "../../src/lib/zb/address";
import { findings, savedPools } from "../../src/lib/zb/proven";
import { readMarket, statusOf, type Market } from "../../src/lib/zb/status";

const HERO = "0xe0801fdfe1c76272d3ea33cab38bc6f85c59dcc8", DOGE = "0x484458e95305218abfbcea8a6920e9023fdcd7be";
const TAKE_A = "0x26bcb55d9caa9a8ac3e2ec2ce087f77999573395", TAKE_B = "0xaa3a09a505ca3a11db6c14f89e7bab39bb0fa9f1";
const MST = "0x9734885b8c150ada3a76efcdb75c5c5e2a7f4caf", OTHER = "0x0e09fabb73bd3ade0a17ecc321fd13a19e81ce82";
const HERO_MAIN = "0xb467b6b019ec9289b52f57ba0bfb09b8fc9b9ec1";
let passed = 0;
const test = (name: string, run: () => void) => { run(); passed++; console.log(`✓ ${name}`); };

// --- Status table: first match wins
const m = (o: Partial<Market>): Market => ({ name: null, symbol: null, poolUsd: 50_000, trades24h: 10, honeypot: false, sellTax: 0, ...o });
const s = (o: Partial<Market>) => statusOf(m(o)).status;
test("dead", () => {
  assert.equal(s({ poolUsd: 999, trades24h: 0 }), "Dead");
  assert.equal(s({ honeypot: true, poolUsd: null, trades24h: null, sellTax: null }), "Dead");
  assert.equal(s({ poolUsd: 0, trades24h: 0, sellTax: null }), "Dead");
});
test("dying", () => {
  assert.equal(s({ poolUsd: 999, trades24h: 1 }), "Dying");
  assert.equal(s({ poolUsd: 1000, trades24h: 0 }), "Dying");
  assert.equal(s({ poolUsd: 9999 }), "Dying");
  assert.equal(s({ sellTax: 0.1 }), "Dying");
  assert.equal(s({ poolUsd: 500, trades24h: null }), "Dying", "can't confirm no trades, so not Dead");
});
test("alive only with the data to say so", () => {
  assert.equal(s({ poolUsd: 10_000, sellTax: 0.099 }), "Alive");
  for (const gap of [{ poolUsd: null }, { honeypot: null }, { sellTax: null }]) assert.equal(s(gap), "Not enough data", JSON.stringify(gap));
  assert.match(statusOf(m({ sellTax: null })).why, /sell tax/);
});
test("no status calls a token safe", () => { for (const o of [{}, { poolUsd: 1 }, { sellTax: null }, { honeypot: true }]) assert.doesNotMatch(statusOf(m(o)).why, /safe|scam|rug/i); });

// --- Reading the two sources
const cg = (res: string | null, vol = "0.0", pools: unknown[] | null = [{ attributes: { transactions: { h24: { buys: 0, sells: 0 } }, reserve_in_usd: "14018" } }]) =>
  ({ token: { data: { attributes: { name: "X", symbol: "X", total_reserve_in_usd: res, volume_usd: { h24: vol } } } }, pools: pools && { data: pools } });
test("an empty value is unknown, never zero", () => {
  const r = readMarket(cg("").token, null, { is_honeypot: "", sell_tax: "" });
  assert.deepEqual([r.poolUsd, r.trades24h, r.honeypot, r.sellTax], [null, null, null, null]);
  assert.deepEqual(Object.values(readMarket(null, null, null)), [null, null, null, null, null, null]);
});
test("TAKE-B's emptied pool: the token total counts, not the old pool figure", () => {
  const c = cg("0.000000000137"), r = readMarket(c.token, c.pools, { is_honeypot: "0", sell_tax: "0" });
  assert.equal(statusOf(r).status, "Dead");
});
test("volume without listed trades isn't 'no trades'", () => { const c = cg("5", "12.5"); assert.equal(readMarket(c.token, c.pools, null).trades24h, null); });
test("taxes run 0 to 1", () => { assert.equal(readMarket(null, null, { sell_tax: "0.0151" }).sellTax, 0.0151); assert.equal(readMarket(null, null, { sell_tax: "abc" }).sellTax, null); });

// --- What we can prove
const pools = savedPools();
test("heroworld: drained loop, linked to npdoge3, one other drained token", () => {
  const f = findings(HERO, pools, null);
  assert.equal(f.loop.state, "drained-loop");
  assert.deepEqual(f.links.map((l) => [l.other.token, l.how]), [[DOGE, "same-main-wallet"]]);
  assert.deepEqual(f.repeats.map((r) => r.token), [DOGE]);
});
test("take-a and take-b: linked both ways, no repeat claim", () => {
  const a = findings(TAKE_A, pools, null), b = findings(TAKE_B, pools, null);
  assert.deepEqual([a.loop.state, a.links[0].other.token, a.links[0].how], ["drained-loop", TAKE_B, "direct-transfer"]);
  assert.deepEqual([b.loop.state, b.links[0].other.token], ["none", TAKE_A]);
  assert.deepEqual([a.repeats, b.repeats], [[], []]);
});
test("mst: drained, no creator loop, no links, no repeats", () => {
  const f = findings(MST, pools, null);
  assert.deepEqual([f.loop.state, f.loop.drained, f.links, f.repeats], ["none", true, [], []]);
  assert.equal(f.headline, "Drained. No creator loop found.");
});
test("unknown token: nothing proven, and it says that isn't safety", () => {
  const f = findings(OTHER, pools, "0x0f9399fc81dac77908a2dde54bb87ee2d17a3373");
  assert.deepEqual([f.loop.state, f.links, f.repeats], ["none", [], []]);
  assert.equal(f.headline, "No proven links yet. That is not the same as safe.");
});
test("new token launched by a proven main wallet: repeat warning with both tokens", () => {
  assert.deepEqual(findings(OTHER, pools, HERO_MAIN.toUpperCase().replace("0X", "0x")).repeats.map((r) => r.token).sort(), [DOGE, HERO].sort());
  assert.match(findings(OTHER, pools, HERO_MAIN).headline, /was behind 2 drained tokens/);
});
test("no repeat warning from an exchange wallet or a refilled pool", () => {
  assert.deepEqual(findings(OTHER, pools, "0x8894e0a0c962cb723c1976a4421c95949be2d4e3").repeats, []);
  const full = new Map([...pools].map(([t, p]) => [t, { ...p, left: p.put }]));
  assert.deepEqual(findings(OTHER, full, HERO_MAIN).repeats, []);
  assert.deepEqual(findings(HERO, full, null).links, []);
});
test("every step of a proof has its transaction", () => {
  for (const t of [HERO, DOGE, TAKE_A]) { const f = findings(t, pools, null); assert.equal(f.steps.length, f.loop.proof.length); for (const x of f.steps) { assert.match(x.hash, /^0x[0-9a-f]{64}$/); assert.ok(x.text); } }
  assert.match(JSON.stringify(findings(HERO, pools, null).steps), /455\.94 BNB back to the main wallet/);
});

test("addresses from links, never from a transaction hash", () => {
  assert.equal(findBnbAddress(` ${TAKE_A.toUpperCase().replace("0X", "0x")} `), TAKE_A);
  assert.equal(findBnbAddress(`https://bscscan.com/token/${MST}?a=${HERO}`), MST);
  assert.equal(findBnbAddress(`https://bscscan.com/tx/0x${"a".repeat(64)}`), null);
  assert.equal(findBnbAddress("DKu9kykSfbN5LBfFXtNNDPaX35o4Fv6vJ9FKk7pZpump"), null);
});
console.log(`\n${passed} passed`);
