// Unit checks for src/lib/risk.ts. Fixture = AVA on 7 Dec (numbers from AGENTS.md).
import assert from "node:assert/strict";
import { assess, safeSize, verdictOf, type Holder, type RiskInput } from "../src/lib/risk";

const now = new Date("2026-12-07T12:00:00Z");
const ago = (min: number) => new Date(now.getTime() - min * 60_000).toISOString();
const values = [1_642_795, 1_185_340, 800_000, 600_000, 491_865]; // top 5 non-LP = $4.72M
const holders: Holder[] = values.map((v, i) => ({ address: `W${i}`, label: null, pct: 10, valueUsd: v }));

const ava: RiskInput = {
  now,
  holders,
  metrics: {
    address: "DKu9kykSfbN5LBfFXtNNDPaX35o4Fv6vJ9FKk7pZpump", symbol: "AVA", priceUsd: 0.007, change24hPct: -40,
    volume24hUsd: 9_000_000, liquidityUsd: 742_029, holders: 47_723, top10ExLpPct: 70.6, lpPct: 5, devPct: 0,
    holderTrend7dPct: 1.1, topHolderShares: [23, 16.6],
  },
  authorities: { mint: "revoked", freeze: "revoked", source: "coingecko", permanentDelegate: false, transferFeePct: null },
  pool: { address: "P", createdAt: "2024-11-13T19:03:45Z", reserveUsd: 742_029 },
  trades: [
    ...Array.from({ length: 6 }, (_, i) => ({ kind: "sell" as const, usd: 1000, wallet: `S${i}`, at: ago(10 + i) })),
    ...Array.from({ length: 4 }, (_, i) => ({ kind: "buy" as const, usd: 1000, wallet: `B${i % 2}`, at: ago(20 + i) })),
    { kind: "buy", usd: 50_000, wallet: "OLD", at: ago(300) }, // outside the hour
  ],
};

const r = assess(ava);
const flag = (id: string) => r.flags.find((f) => f.id === id)!;
assert.equal(r.verdict.level, "High risk");
assert.equal(flag("top10").status, "fail");
assert.equal(flag("biggest_wallet").status, "fail"); // $1.64M > $742k
assert.ok(Math.abs(r.dumpRisk!.ratio - 6.4) < 0.05, `ratio ${r.dumpRisk!.ratio}`);
assert.ok(Math.abs(r.dumpRisk!.top5Usd - 4_720_000) < 5_000);
assert.equal(r.safeSizeUsd, 7_600);
assert.equal(flag("sell_pressure").status, "pass"); // 60% sells in the hour
assert.equal(flag("turnover").status, "warn"); // 12×
assert.equal(flag("mint_authority").status, "pass");
assert.equal(r.trading!.uniqueWallets, 9);
console.log(`✓ AVA: ${r.verdict.level} — ${r.verdict.headline}; ratio ${r.dumpRisk!.ratio.toFixed(1)}×; safe size $${r.safeSizeUsd}`);

// Missing data is unknown, never a pass
const bare = assess({ ...ava, holders: [], trades: null, pool: null,
  metrics: { ...ava.metrics, top10ExLpPct: 0, devPct: null, holderTrend7dPct: null, liquidityUsd: 0 },
  authorities: { mint: null, freeze: null, source: "coingecko", permanentDelegate: null, transferFeePct: null } });
for (const f of bare.flags) assert.equal(f.status, "unknown", f.id);
assert.equal(bare.safeSizeUsd, null);
assert.equal(bare.verdict.level, "Lower risk");
console.log("✓ missing data → every flag unknown");

// Verdict rules
assert.equal(verdictOf([{ id: "freeze_authority", status: "fail", text: "x", source: "rpc" }]).level, "High risk");
assert.equal(verdictOf([{ id: "pool_age", status: "fail", text: "x", source: "coingecko" }]).level, "Caution");
assert.equal(verdictOf([{ id: "turnover", status: "warn", text: "x", source: "coingecko" }]).level, "Lower risk");
assert.equal(verdictOf([{ id: "turnover", status: "warn", text: "x", source: "coingecko" }, { id: "pool_age", status: "warn", text: "y", source: "coingecko" }]).level, "Caution");
const fresh = assess({ ...ava, pool: { ...ava.pool!, createdAt: ago(30) }, metrics: { ...ava.metrics, top10ExLpPct: 20 }, holders: [{ address: "x", label: null, pct: 2, valueUsd: 100 }] });
assert.equal(fresh.flags.find((f) => f.id === "pool_age")!.status, "fail");
assert.equal(fresh.verdict.level, "Caution");
const dumping = assess({ ...ava, trades: Array.from({ length: 10 }, (_, i) => ({ kind: i < 9 ? "sell" as const : "buy" as const, usd: 500, wallet: `w${i}`, at: ago(i + 1) })) });
assert.equal(dumping.flags.find((f) => f.id === "sell_pressure")!.status, "fail");
assert.equal(safeSize(0), null);
const dust = assess({ ...ava, trades: Array.from({ length: 10 }, (_, i) => ({ kind: "sell" as const, usd: 50, wallet: `w${i}`, at: ago(i + 1) })) });
assert.equal(dust.flags.find((f) => f.id === "sell_pressure")!.status, "unknown");
console.log("✓ verdict rules");

// Base (EVM): contract flags replace the Solana authority flags
const calm = { ...ava, metrics: { ...ava.metrics, top10ExLpPct: 20, volume24hUsd: 500_000 }, holders: [{ address: "x", label: null, pct: 2, valueUsd: 100 }],
  trades: Array.from({ length: 10 }, (_, i) => ({ kind: i % 2 ? "sell" as const : "buy" as const, usd: 500, wallet: `w${i}`, at: ago(i + 1) })) };
const evm = (c: Partial<NonNullable<RiskInput["contract"]>>) =>
  assess({ ...calm, contract: { owner: "renounced", upgradeable: false, mintFunction: false, honeypot: false, ...c } });
const clean = evm({});
const ids = clean.flags.map((f) => f.id);
assert.ok(!ids.includes("mint_authority") && !ids.includes("freeze_authority"), "no Solana authority flags on Base");
assert.ok(["owner", "upgradeable", "mint_function", "honeypot", "tax_blacklist"].every((id) => ids.includes(id)));
assert.equal(clean.flags.find((f) => f.id === "tax_blacklist")!.status, "unknown"); // never checked → never ✓
assert.equal(clean.verdict.level, "Lower risk");
assert.equal(evm({ owner: "active" }).verdict.level, "High risk");
assert.equal(evm({ honeypot: true }).verdict.level, "High risk");
assert.equal(evm({ upgradeable: true }).verdict.level, "Lower risk"); // one warn
assert.equal(evm({ upgradeable: true, mintFunction: true }).verdict.level, "Caution"); // two warns
const blind = evm({ owner: null, upgradeable: null, mintFunction: null, honeypot: null });
assert.ok(["owner", "upgradeable", "mint_function", "honeypot"].every((id) => blind.flags.find((f) => f.id === id)!.status === "unknown"));
assert.equal(clean.flags.find((f) => f.id === "owner")!.source, "rpc");
assert.equal(clean.flags.find((f) => f.id === "honeypot")!.source, "coingecko");
console.log("✓ Base contract flags");
