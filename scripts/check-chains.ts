// Offline checks for multi-chain: address detection, pool labels, and Base recipes that round-trip
// without touching any Solana cloth. Run: npm run test:chains
import { weave } from "../src/lib/cloth";
import { toMetrics } from "../src/lib/cloth/metrics";
import { freeze, fromAttributes, toAttributes } from "../src/lib/cloth/recipe";
import { findToken, isPoolLabel, oraclePath } from "../src/lib/chains";

let failed = 0;
const ok = (cond: boolean, what: string) => { console.log(`${cond ? "✓" : "✗"} ${what}`); if (!cond) failed++; };

// --- detection
const AVA = "DKu9kykSfbN5LBfFXtNNDPaX35o4Fv6vJ9FKk7pZpump";
const DEGEN = "0x4ed4e862860bed51a9570b96d89af5e1b0efefed";
const eq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
ok(eq(findToken(AVA), { chain: "solana", address: AVA }), "bare Solana address → solana");
ok(eq(findToken(`https://pump.fun/coin/${AVA}`), { chain: "solana", address: AVA }), "pump.fun link → solana");
ok(eq(findToken(DEGEN), { chain: "base", address: DEGEN }), "bare 0x address → base");
ok(eq(findToken("0x4ED4E862860BED51A9570B96D89AF5E1B0EFEFED"), { chain: "base", address: DEGEN }), "checksummed/upper 0x → lowercase base");
ok(eq(findToken(`https://basescan.org/token/${DEGEN}`), { chain: "base", address: DEGEN }), "BaseScan link → base");
ok(eq(findToken(`https://www.geckoterminal.com/base/pools/${DEGEN}`), { chain: "base", address: DEGEN }), "GeckoTerminal /base/ link → base");
ok(findToken("degen") === null, "a name is not an address");
ok(findToken(`0x${"a".repeat(64)}`) === null, "a 32-byte hash is not an address");
ok(oraclePath("base", "0x4ED4E862860BED51A9570B96D89AF5E1B0EFEFED") === `/oracle/base/${DEGEN}`, "oracle path lowercases Base");

// --- pool labels (probe of 21 Dec, docs/base-probe.md)
ok(isPoolLabel("solana", "LP") && !isPoolLabel("solana", "PoolManager"), "Solana: only \"LP\" is a pool");
ok(isPoolLabel("base", "LP") && isPoolLabel("base", "PoolManager") && isPoolLabel("base", "Volatile AMM - USDC/AERO (VAMM-USDC/AERO)"), "Base: LP, PoolManager, Aerodrome AMM are pools");
ok(!isPoolLabel("base", "Voting Escrow") && !isPoolLabel("base", "OtcVesting") && !isPoolLabel("base", "Cold Wallet") && !isPoolLabel("base", null), "Base: locking contracts and wallets are holders");

// --- metrics: Base excludes PoolManager from top-10 ex-LP; Solana metrics carry no chain
const raw = {
  token: { data: { attributes: { symbol: "QUADRA", price_usd: "0.0027", volume_usd: { h24: "50000" }, total_reserve_in_usd: "280191" } } },
  info: { data: { attributes: { holders: { count: 2010, distribution_percentage: { top_10: "34.2274" } } } } },
  top: { data: { attributes: { holders: [
    { rank: 1, label: "PoolManager", percentage: "6.9088", value: "174273" },
    { rank: 2, label: null, percentage: "5.8839", value: "150000" },
  ] } } },
  chart: { data: { attributes: { token_holders_list: [] as [string, number][] } } },
  hourly: { data: { attributes: { ohlcv_list: [] as [number, number, number, number, number, number][] } } },
};
const mb = toMetrics("0xb200000000000000000000bdb78b7b145fb15d7f", raw, "base");
const ms = toMetrics(AVA, raw, "solana");
ok(mb.chain === "base" && Math.abs(mb.lpPct - 6.9088) < 1e-9 && Math.abs(mb.top10ExLpPct - (34.2274 - 6.9088)) < 1e-9, "Base: PoolManager counted as pool");
ok(!("chain" in ms) && ms.lpPct === 0, "Solana: no chain key, PoolManager not a pool");

// --- recipes: Base round-trips with its chain; Solana attributes have no chain key
const date = "2026-12-21";
const rb = freeze(mb, date);
const attrsB = toAttributes(rb);
const backB = fromAttributes(attrsB);
ok(backB.metrics.chain === "base" && attrsB.some((a) => a.key === "chain" && a.value === "base"), "Base recipe stores chain");
ok(weave(rb.metrics, date).card === weave(backB.metrics, backB.date).card, "Base cloth identical after round-trip");
const rs = freeze(ms, date);
ok(!toAttributes(rs).some((a) => a.key === "chain"), "Solana recipe has no chain attribute");
// same metrics, different chain → different seed → different cloth
const sameButSolana = { ...mb, chain: undefined };
delete (sameButSolana as { chain?: string }).chain;
ok(weave(mb, date).spec.seed !== weave(sameButSolana, date).spec.seed, "Base seed differs from the Solana seed");
ok(weave(sameButSolana, date).spec.seed === `${mb.address}:${date}`, "Solana seed format unchanged");

if (failed) { console.log(`\n${failed} failed`); process.exit(1); }
console.log("\nall chain checks passed");
