// Tests for src/lib/zb/trail.ts against real BNB Chain data. Offline. Run: npx tsx scripts/zb/check-trail.ts
import assert from "node:assert/strict";
import trails from "../../src/lib/zb/fixtures/trails.json";
import chain from "../../src/lib/zb/fixtures/chain.json";
import { KNOWN_WALLETS } from "../../src/lib/zb/knownWallets";
import { describeLoop, findLink, findLoop, type BnbTx, type Pool } from "../../src/lib/zb/trail";

const BNB = BigInt(10) ** BigInt(18);
const txs: BnbTx[] = chain.txs.map((t) => ({ ...t, wei: BigInt(t.wei) }));
const poolOf = (id: keyof typeof chain.pools): Pool => { const p = chain.pools[id]; return { ...p, coin: p.coin as Pool["coin"], put: BigInt(p.put), left: BigInt(p.left) }; };
const caseOf = (id: string) => { const c = trails.cases.find((x) => x.id === id); assert.ok(c, id); return c; };
const without = (...hashes: string[]) => txs.filter((t) => !hashes.some((h) => h.toLowerCase() === t.hash));
const change = (hash: string, edit: Partial<BnbTx>) => txs.map((t) => (t.hash === hash.toLowerCase() ? { ...t, ...edit } : t));
const lower = (s: string | undefined) => { assert.ok(s); return s.toLowerCase(); };

let passed = 0, failed = 0;
function test(name: string, run: () => void) {
  try { run(); passed++; console.log(`✓ ${name}`); } catch (e) { failed++; console.log(`✕ ${name}\n    ${e instanceof Error ? e.message.split("\n").slice(0, 6).join("\n    ") : e}`); }
}

const IDS = ["heroworld-2022", "npdoge3-2022", "take-a-2026"] as const;
const [hero, doge, takeA, mst] = [...IDS, "mst-2026"].map(caseOf);
const loops = [hero, doge, takeA].map((c, i) => ({ c, pool: poolOf(IDS[i]) }));
const direct = trails.links.find((l) => l.id === "take-a-to-take-b")!;
const sideA = { token: takeA.token, pool: poolOf("take-a-2026") }, sideB = { token: direct.tokenB!, pool: null };
const heroSide = { token: hero.token, pool: poolOf("heroworld-2022") }, dogeSide = { token: doge.token, pool: poolOf("npdoge3-2022") };

// --- The table in UPDATE.md
for (const { c, pool } of loops) test(`${c.id}: loop found, right wallets`, () => {
  const r = findLoop(c.token, txs, pool);
  assert.equal(r.state, "drained-loop");
  assert.equal(r.creator, lower(c.creator));
  assert.equal(r.mainWallet, lower(c.mainWallet));
  assert.ok(r.backWei >= r.inWei);
});
test("npdoge3 has the same main wallet as heroworld", () => assert.equal(findLoop(doge.token, txs, dogeSide.pool).mainWallet, findLoop(hero.token, txs, heroSide.pool).mainWallet));
test("take-a: middle wallet found, with both of its transfers in the proof", () => {
  const r = findLoop(takeA.token, txs, sideA.pool);
  assert.equal(r.middleWallet, lower(takeA.middleWallet));
  for (const m of takeA.moneyIn!) assert.ok(r.proof.includes(m.hash), m.hash);
});
test("heroworld to npdoge3: linked by the same main wallet", () => {
  const r = findLink(heroSide, dogeSide, txs);
  assert.deepEqual([r.linked, r.how, r.wallet], [true, "same-main-wallet", lower(hero.mainWallet)]);
});
test("take-a to take-b: linked by 15.65 BNB between creators", () => {
  const r = findLink(sideA, sideB, txs);
  assert.deepEqual([r.linked, r.how], [true, "direct-transfer"]);
  assert.equal(r.wei * BigInt(100) / BNB, BigInt(1565));
  assert.deepEqual(findLink(sideB, sideA, txs).linked, true);
});
test("lookalike dust is ignored", () => {
  const dust = trails.dustTraps[0].hash;
  for (const { c, pool } of loops) assert.ok(!findLoop(c.token, txs, pool).proof.includes(dust));
  assert.notEqual(findLoop(takeA.token, txs, sideA.pool).mainWallet, lower(trails.dustTraps[0].from));
});
const mstPool: Pool = { token: lower(mst.token), openedBy: lower(mst.creator), at: { block: mst.pool!.openedBlock, index: 0 }, coin: "USDT", put: BigInt(1_559_893) * BNB, left: BigInt(79) * BNB };
test("mst: drained, and never called a creator loop", () => {
  const r = findLoop(mst.token, txs, mstPool);
  assert.deepEqual([r.state, r.drained, r.creator], ["none", true, lower(mst.creator)]);
  assert.equal(describeLoop(r), "Drained. No creator loop found.");
});
for (const { c, pool } of loops) {
  for (const [role, hash] of [["launch", c.launch], ["money back", c.moneyBack!.hash]] as const) test(`${c.id} without its ${role}: not proven`, () => assert.equal(findLoop(c.token, without(hash!), pool).state, "none"));
  test(`${c.id} without its money in: not proven`, () => assert.equal(findLoop(c.token, without(...c.moneyIn!.map((m) => m.hash)), pool).state, "none"));
  test(`${c.id} without its pool: not proven`, () => assert.equal(findLoop(c.token, txs, null).state, "none"));
  test(`${c.id} with the pool still full: not a warning`, () => {
    const r = findLoop(c.token, txs, { ...pool, left: pool.put });
    assert.equal(r.state, "open-loop");
    assert.match(describeLoop(r), /^Money loop, pool still open\./);
  });
}
test("take-a through the middle wallet only: proven with both legs, not with one", () => {
  const [toMiddle, toCreator, straight] = takeA.moneyIn!.map((m) => m.hash);
  assert.equal(findLoop(takeA.token, without(straight), sideA.pool).state, "drained-loop");
  assert.equal(findLoop(takeA.token, without(straight, toMiddle), sideA.pool).state, "none");
  assert.equal(findLoop(takeA.token, without(straight, toCreator), sideA.pool).state, "none");
});

// --- The "always" rules, and ways to fool it
const big = doge.moneyIn![0].hash, back = doge.moneyBack!.hash, dogeLoop = (list: BnbTx[], pool: Pool = dogeSide.pool) => findLoop(doge.token, list, pool).state;
test("failed transactions don't count", () => { assert.equal(dogeLoop(change(big, { ok: false })), "none"); assert.equal(dogeLoop(change(doge.launch!, { ok: false })), "none"); });
test("only plain BNB transfers count", () => assert.equal(dogeLoop(change(back, { plain: false })), "none"));
test("under 0.01 BNB is ignored, exactly 0.01 counts", () => {
  assert.equal(dogeLoop(change(big, { wei: BNB / BigInt(100) - BigInt(1) })), "none");
  assert.equal(dogeLoop(change(big, { wei: BNB / BigInt(100) })), "drained-loop");
});
test("money back must be at least the money in", () => assert.equal(dogeLoop(change(back, { wei: BigInt(250) * BNB })), "none"));
test("money sent before the launch isn't money back", () => assert.equal(dogeLoop(change(back, { block: 1 })), "none"));
test("money in after the pool opened doesn't count", () => assert.equal(dogeLoop(change(big, { block: dogeSide.pool.at.block + 1 })), "none"));
test("a transaction submitted twice counts once", () => assert.equal(findLoop(doge.token, [...txs, ...txs], dogeSide.pool).inWei, findLoop(doge.token, txs, dogeSide.pool).inWei));
test("an address matching only at both ends isn't the same wallet", () => {
  const main = lower(doge.mainWallet), alike = main.slice(0, 6) + "0".repeat(32) + main.slice(-4);
  assert.equal(dogeLoop(change(back, { to: alike })), "none");
});
test("exchange wallets can't be a main wallet, or link two creators", () => {
  const ex = [...KNOWN_WALLETS.keys()][0];
  assert.equal(dogeLoop(txs.map((t) => (t.hash === big ? { ...t, from: ex } : t.hash === back ? { ...t, to: ex } : t))), "none");
});
test("a pool opened by someone else can't make an honest token look drained", () => assert.equal(dogeLoop(txs, { ...dogeSide.pool, openedBy: "0x" + "9".repeat(40) }), "none"));
test("another token's pool isn't accepted", () => assert.equal(dogeLoop(txs, heroSide.pool), "none"));
test("a pool with 1% left isn't drained, just under 1% is", () => {
  const { put } = dogeSide.pool;
  assert.equal(dogeLoop(txs, { ...dogeSide.pool, left: put / BigInt(100) }), "open-loop");
  assert.equal(dogeLoop(txs, { ...dogeSide.pool, left: put / BigInt(100) - BigInt(1) }), "drained-loop");
});
test("under 1 BNB between creators is no link, exactly 1 is", () => {
  const h = direct.transfer!.hash;
  assert.equal(findLink(sideA, sideB, change(h, { wei: BNB - BigInt(1) })).linked, false);
  assert.equal(findLink(sideA, sideB, change(h, { wei: BNB })).linked, true);
});
test("a link needs both launches", () => assert.equal(findLink(sideA, sideB, without(direct.launchB!)).linked, false));
test("same main wallet needs both pools drained", () => assert.equal(findLink(heroSide, { ...dogeSide, pool: { ...dogeSide.pool, left: dogeSide.pool.put } }, txs).linked, false));
test("unrelated tokens, and a token with itself, aren't linked", () => {
  assert.equal(findLink(heroSide, sideA, txs).linked, false);
  assert.equal(findLink(heroSide, { token: mst.token, pool: mstPool }, txs).linked, false);
  assert.equal(findLink(heroSide, heroSide, txs).linked, false);
});
test("upper-case input addresses still work", () => assert.equal(findLoop("0x" + doge.token.slice(2).toUpperCase(), txs, dogeSide.pool).state, "drained-loop"));
test("wording describes transactions, not people", () => {
  for (const { c, pool } of loops) for (const left of [BigInt(0), pool.put]) assert.doesNotMatch(describeLoop(findLoop(c.token, txs, { ...pool, left })), /scam|rug|fraud|thief|criminal|safe/i);
  assert.match(describeLoop(findLoop(hero.token, txs, heroSide.pool)), /455\.94 BNB/);
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exitCode = failed ? 1 : 0;
