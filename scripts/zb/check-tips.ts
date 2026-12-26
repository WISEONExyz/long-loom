// Tests for tips: proof checking and deposit matching. Offline, on saved chain data. Run: npx tsx scripts/zb/check-tips.ts
import assert from "node:assert/strict";
import chain from "../../src/lib/zb/fixtures/chain.json";
import trails from "../../src/lib/zb/fixtures/trails.json";
import { KNOWN_TOKENS, savedLaunch, savedPools } from "../../src/lib/zb/proven";
import { buildMemo } from "../../src/lib/zb/tipMemo";
import { pairKey, settle, toDeposit, viewOf, type Deposit, type Tip, type TipStore } from "../../src/lib/zb/tips";
import type { BnbTx } from "../../src/lib/zb/trail";
import { findHashes, verifyTip, type ChainReader } from "../../src/lib/zb/verifyTip";

let passed = 0;
const test = async (name: string, run: () => Promise<void> | void) => { await run(); passed++; console.log(`✓ ${name}`); };
const c = (id: string) => trails.cases.find((x) => x.id === id)!;
const hero = c("heroworld-2022"), doge = c("npdoge3-2022"), takeA = c("take-a-2026"), mst = c("mst-2026"), take = trails.links[0];
const txs = new Map<string, BnbTx>(chain.txs.map((t) => [t.hash, { ...t, wei: BigInt(t.wei) }]));
const pools = savedPools();
let lookups = 0;
const reader: ChainReader = {
  fetchTx: async (h) => txs.get(h) ?? null,
  fetchPool: async (token, add) => (trails.cases.some((x) => x.poolAdd?.toLowerCase() === add && x.token.toLowerCase() === token) ? pools.get(token)! : null),
  findLaunch: async (token) => { lookups++; const t = [...txs.values()].find((x) => x.created === token); return t ? { hash: t.hash, from: t.from } : null; },
};
const check = (tokenA: unknown, tokenB: unknown, hashes: unknown, r = reader) => verifyTip({ tokenA, tokenB, hashes }, r);
const problem = async (...a: Parameters<typeof check>) => { const r = await check(...a); assert.equal(r.ok, false); return r.ok ? "" : r.problem; };

type Row = Tip & { pair: string };
/** Same rules as 003_zb.sql: codes and txids are unique, and one queued tip per pair */
class MemoryStore implements TipStore {
  tips = new Map<string, Row>(); deposits = new Map<string, Deposit & { outcome?: string; reason?: string | null }>(); crashOnClose = false;
  add(code: string, pair: string, expiresAt: string) { this.tips.set(code, { code, pair, status: "awaiting", reason: null, txid: null, expiresAt }); }
  async noteDeposit(d: Deposit) { const old = this.deposits.get(d.txid); if (!old) this.deposits.set(d.txid, { ...d }); return !old?.outcome; }
  async getTip(code: string) { const t = this.tips.get(code); return t ? { ...t } : null; }
  async settleTip(d: Deposit, to: "queued" | "refund", reason: Tip["reason"]) {
    const t = this.tips.get(d.code)!;
    if (t.status !== "awaiting") return "not_awaiting" as const;
    if (to === "queued" && [...this.tips.values()].some((x) => x.pair === t.pair && x.status === "queued")) return "taken" as const;
    Object.assign(t, { status: to, reason, txid: d.txid }); return "done" as const;
  }
  async closeDeposit(txid: string, o: { outcome: string; reason: string | null }) { if (this.crashOnClose) { this.crashOnClose = false; throw new Error("crash"); } Object.assign(this.deposits.get(txid)!, o); }
}
const REFUND = "utest1" + "q".repeat(180), A = "A".repeat(16), B = "B".repeat(16);
const T0 = Date.parse("2026-12-24T12:00:00Z"), END = new Date(T0 + 30 * 60_000).toISOString();
let n = 0;
const dep = (code: string, o: Partial<{ amountZat: number; min: number; txid: string }> = {}) =>
  toDeposit({ txid: o.txid ?? `tx${++n}`, memo: buildMemo(code, REFUND), amountZat: o.amountZat ?? 1_000_000, block: 100, blockTimeS: (T0 + (o.min ?? 1) * 60_000) / 1000 })!;
const fresh = () => { const s = new MemoryStore(); s.add(A, "p", END); s.add(B, "p", END); return s; };

async function main() {
  const [HERO, DOGE, TAKE_A, TAKE_B, MST] = [hero.token, doge.token, takeA.token, take.tokenB!, mst.token];
  const both = [hero, doge].flatMap((x) => [x.poolAdd!, x.moneyBack!.hash]).concat(hero.moneyIn![1].hash, doge.moneyIn![0].hash);

  await test("take pair: proven by one transfer; launches are looked up", async () => {
    const r = await check(TAKE_A, TAKE_B, [take.transfer!.hash]);
    assert.ok(r.ok && r.link.how === "direct-transfer" && r.link.proof.length === 3);
    assert.match(r.ok ? r.text : "", /15\.65 BNB/); assert.equal(lookups, 2);
  });
  await test("either order, links, capitals and repeats are fine", async () => {
    const h = take.transfer!.hash;
    assert.ok((await check(`https://bscscan.com/token/${TAKE_B}`, TAKE_A.toUpperCase().replace("0X", "0x"), [`https://bscscan.com/tx/${h}`, h, h.toUpperCase().replace("0X", "0x")])).ok);
    assert.equal(findHashes(`${h}\nhttps://bscscan.com/tx/${h}`).length, 1);
    assert.equal(pairKey(TAKE_A, TAKE_B), pairKey(TAKE_B.toLowerCase(), TAKE_A));
  });
  await test("same main wallet: fits in 8 transactions, fails without either pool", async () => {
    assert.ok(both.length <= 8);
    const r = await check(HERO, DOGE, both); assert.ok(r.ok && r.link.how === "same-main-wallet");
    for (const x of [hero, doge]) assert.match(await problem(HERO, DOGE, both.filter((h) => h !== x.poolAdd)), /don't prove a link/);
  });
  await test("unrelated or dust proof is refused", async () => {
    assert.match(await problem(TAKE_A, TAKE_B, [trails.dustTraps[0].hash]), /don't prove/);
    assert.match(await problem(TAKE_A, HERO, [take.transfer!.hash]), /don't prove/);
    assert.match(await problem(MST, TAKE_A, [mst.drain!]), /don't prove/);
  });
  await test("bad input is refused with a reason", async () => {
    const h = take.transfer!.hash;
    assert.match(await problem("hello", TAKE_B, [h]), /both token/); assert.match(await problem(null, {}, [h]), /both token/);
    assert.match(await problem(TAKE_A, TAKE_A, [h]), /same token/);
    for (const x of [[], undefined, "x", [1], ["0x12"]]) assert.match(await problem(TAKE_A, TAKE_B, x), /at least one/);
    assert.match(await problem(TAKE_A, TAKE_B, Array.from({ length: 9 }, (_, i) => "0x" + String(i).repeat(64))), /8 transactions at most/);
    assert.match(await problem(TAKE_A, TAKE_B, ["0x" + "1".repeat(64)]), /Not found/);
    assert.match(await problem(TAKE_A, "0x" + "9".repeat(40), [h]), /no contract at the second/);
  });
  await test("a node failure is an error, not a failed proof", async () => { await assert.rejects(check(TAKE_A, TAKE_B, [take.transfer!.hash], { ...reader, fetchTx: async () => { throw new Error("down"); } })); });

  await test("right amount in time: queued", async () => { const s = fresh(); assert.deepEqual(await settle(s, dep(A)), { outcome: "queued", reason: null }); assert.equal(s.tips.get(A)!.status, "queued"); });
  await test("wrong amount or late: owed back", async () => {
    for (const z of [999_999, 1_000_001]) assert.equal((await settle(fresh(), dep(A, { amountZat: z })))!.reason, "wrong_amount");
    assert.equal((await settle(fresh(), dep(A, { min: 33 })))!.reason, "late");
    assert.equal((await settle(fresh(), dep(A, { min: 31 })))!.outcome, "queued", "2 minutes of clock drift");
  });
  await test("only the first proof of a link is queued; the second is owed back", async () => { const s = fresh(); await settle(s, dep(A)); assert.deepEqual(await settle(s, dep(B)), { outcome: "refund", reason: "already_proven" }); assert.equal(s.tips.get(B)!.status, "refund"); });
  await test("an unpaid claim doesn't block anyone", async () => assert.equal((await settle(fresh(), dep(B)))!.outcome, "queued"));
  await test("paying twice: the second payment is owed back, the tip stays queued", async () => { const s = fresh(); await settle(s, dep(A)); assert.equal((await settle(s, dep(A)))!.reason, "extra"); assert.equal(s.tips.get(A)!.status, "queued"); });
  await test("seeing the same payment again changes nothing", async () => { const s = fresh(), d = dep(A); await settle(s, d); assert.equal(await settle(s, d), null); });
  await test("stopped half way: finishes the same way next time", async () => {
    const s = fresh(), d = dep(A); s.crashOnClose = true; await assert.rejects(settle(s, d));
    assert.deepEqual(await settle(s, d), { outcome: "queued", reason: null });
  });
  await test("two scans at once: one result", async () => {
    const s = fresh(), d = dep(A), rs = await Promise.all([settle(s, d), settle(s, d)]);
    assert.ok(rs.every((r) => !r || r.outcome === "queued")); assert.equal(s.deposits.get(d.txid)!.outcome, "queued");
  });
  await test("unknown code is kept for a refund; other memos are ignored", async () => {
    assert.equal((await settle(fresh(), dep("C".repeat(16))))!.reason, "unknown_code");
    for (const memo of ["", "hello", `DT1|${A}|u1abc`]) assert.equal(toDeposit({ txid: "x", memo, amountZat: 1, block: 1, blockTimeS: 1 }), null);
  });
  await test("every known token's launch is saved; others are looked up", () => {
    for (const t of KNOWN_TOKENS) assert.ok(savedLaunch(t.token.toUpperCase().replace("0X", "0x")), t.name);
    assert.equal(savedLaunch("0x" + "1".repeat(40)), null);
  });
  await test("what the tipster sees", () => {
    const t = { code: A, reason: null, txid: null, expiresAt: END } as const;
    assert.equal(viewOf({ ...t, status: "awaiting" }, new Date(T0)).state, "waiting");
    assert.equal(viewOf({ ...t, status: "awaiting" }, new Date(T0 + 33 * 60_000)).state, "expired");
    assert.equal(viewOf({ ...t, status: "queued" }, new Date(T0 + 99 * 60_000)).state, "queued");
  });
  console.log(`\n${passed} passed`);
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
