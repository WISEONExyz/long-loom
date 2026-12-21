// Verdict, red flags, dump-risk and safe size. Pure: no fetching, no clock reads (pass `now`).
// Every number comes from data we fetched; anything missing is "unknown", never a pass.
import type { TokenMetrics } from "./cloth/types";

export type FlagStatus = "fail" | "warn" | "pass" | "unknown";
export type FlagSource = "coingecko" | "rpc";
export type RiskLevel = "High risk" | "Caution" | "Lower risk";

export interface Flag {
  id: string;
  status: FlagStatus;
  text: string;
  source: FlagSource;
}

export interface Holder {
  address: string;
  label: string | null;
  pct: number;
  valueUsd: number | null;
}

export interface Authorities {
  /** "active" = someone can still print / freeze; null = not known */
  mint: "active" | "revoked" | null;
  freeze: "active" | "revoked" | null;
  source: FlagSource;
  /** Token-2022 only; null when the token program wasn't read */
  permanentDelegate: boolean | null;
  transferFeePct: number | null;
}

/** EVM tokens (Base): read from the contract, plus CoinGecko's honeypot field. Each null = not checked. */
export interface Contract {
  owner: "active" | "renounced" | "none" | null;
  upgradeable: boolean | null;
  /** a mint(address,uint256) entry point in the code: a heuristic */
  mintFunction: boolean | null;
  /** CoinGecko is_honeypot: true / false; null when it says "unknown" or nothing */
  honeypot: boolean | null;
}

export interface Pool {
  address: string;
  createdAt: string | null;
  reserveUsd: number | null;
}

export interface Trade {
  kind: "buy" | "sell";
  usd: number;
  wallet: string;
  at: string;
}

export interface RiskInput {
  metrics: TokenMetrics;
  holders: Holder[];
  authorities: Authorities;
  /** set for EVM chains: replaces the Solana mint/freeze authority flags */
  contract?: Contract;
  pool: Pool | null;
  /** recent trades of the top pool, any order; null when unavailable */
  trades: Trade[] | null;
  now: Date;
}

export interface Risk {
  verdict: { level: RiskLevel; headline: string };
  flags: Flag[];
  dumpRisk: { top5Usd: number; poolUsd: number; ratio: number } | null;
  safeSizeUsd: number | null;
  pulse: { holders: number; volume24hUsd: number; holderTrend7dPct: number | null; poolAgeHours: number | null };
  trading: { trades: number; uniqueWallets: number; top4SharePct: number; sellSharePct: number } | null;
  /** sells as % of the last hour's USD volume; null when there wasn't enough trading to tell */
  lastHourSellPct: number | null;
}

const HOUR = 3_600_000;
/** Below this much trading in the last hour, the buy/sell split is noise. */
const MIN_HOUR_USD = 1_000;

export const usd = (n: number) =>
  n >= 1e9 ? `$${(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `$${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `$${Math.round(n).toLocaleString("en-US")}` : `$${n.toFixed(2)}`;
const pct = (n: number) => `${n >= 10 ? Math.round(n) : n.toFixed(1)}%`;

/** Round to 2 significant figures. */
export const sig2 = (n: number) => (n <= 0 ? 0 : Number(n.toPrecision(2)));

/** Largest trade that moves the price about 2% in a constant-product pool: R = liquidity ÷ 2, size = 0.02·R ÷ 0.98. */
export function safeSize(liquidityUsd: number): number | null {
  if (!(liquidityUsd > 0)) return null;
  return sig2((0.02 * (liquidityUsd / 2)) / 0.98);
}

export function dumpRisk(holders: Holder[], poolUsd: number): Risk["dumpRisk"] {
  const top5 = holders.filter((h) => h.label !== "LP" && h.valueUsd != null).slice(0, 5);
  if (top5.length === 0 || !(poolUsd > 0)) return null;
  const top5Usd = top5.reduce((s, h) => s + (h.valueUsd ?? 0), 0);
  return { top5Usd, poolUsd, ratio: top5Usd / poolUsd };
}

/** Who's trading, over the trades we have (CoinGecko returns up to the last 300 in 24h). */
export function trading(trades: Trade[] | null): Risk["trading"] {
  if (!trades || trades.length === 0) return null;
  const total = trades.reduce((s, t) => s + t.usd, 0);
  if (!(total > 0)) return null;
  const byWallet = new Map<string, number>();
  for (const t of trades) byWallet.set(t.wallet, (byWallet.get(t.wallet) ?? 0) + t.usd);
  const top4 = [...byWallet.values()].sort((a, b) => b - a).slice(0, 4).reduce((s, v) => s + v, 0);
  const sells = trades.filter((t) => t.kind === "sell").reduce((s, t) => s + t.usd, 0);
  return { trades: trades.length, uniqueWallets: byWallet.size, top4SharePct: (top4 / total) * 100, sellSharePct: (sells / total) * 100 };
}

export function assess(input: RiskInput): Risk {
  const { metrics: m, holders, authorities: a, pool, trades, now } = input;
  const flags: Flag[] = [];
  const cg: FlagSource = "coingecko";
  const add = (id: string, status: FlagStatus, text: string, source: FlagSource = cg) => flags.push({ id, status, text, source });

  if (input.contract) evmFlags(input.contract, add);
  // Authorities (Solana)
  else {
  add("mint_authority", a.mint === "active" ? "fail" : a.mint === "revoked" ? "pass" : "unknown",
    a.mint === "active" ? "The creator can print more" : a.mint === "revoked" ? "No one can print more" : "Can the creator print more? Not enough data", a.source);
  add("freeze_authority", a.freeze === "active" ? "fail" : a.freeze === "revoked" ? "pass" : "unknown",
    a.freeze === "active" ? "The creator can freeze your tokens" : a.freeze === "revoked" ? "No one can freeze your tokens" : "Can the creator freeze tokens? Not enough data", a.source);
  if (a.permanentDelegate) add("permanent_delegate", "fail", "Someone can move your tokens", "rpc");
  if (a.transferFeePct != null && a.transferFeePct > 0) add("transfer_fee", "warn", `${pct(a.transferFeePct)} fee on every transfer`, "rpc");
  }

  // Concentration
  const top10Known = holders.length > 0 || m.top10ExLpPct > 0;
  add("top10", !top10Known ? "unknown" : m.top10ExLpPct >= 60 ? "fail" : "pass",
    top10Known ? `Top 10 wallets hold ${pct(m.top10ExLpPct)}, not counting the pool` : "Top 10 wallets: not enough data");

  const biggest = holders.find((h) => h.label !== "LP" && h.valueUsd != null);
  const poolUsd = m.liquidityUsd;
  if (!biggest || !(poolUsd > 0)) add("biggest_wallet", "unknown", "Biggest wallet vs the pool: not enough data");
  else if ((biggest.valueUsd ?? 0) > poolUsd) add("biggest_wallet", "fail", `The biggest wallet holds ${usd(biggest.valueUsd!)}, more than the whole pool (${usd(poolUsd)})`);
  else add("biggest_wallet", "pass", `The biggest wallet holds ${usd(biggest.valueUsd!)}, less than the pool (${usd(poolUsd)})`);

  add("developer", m.devPct == null ? "unknown" : m.devPct > 5 ? "fail" : "pass",
    m.devPct == null ? "Developer's share: not enough data" : `The developer holds ${pct(m.devPct)}`);

  // Sell pressure: last hour of the top pool's trades
  let lastHourSellPct: number | null = null;
  const lastHour = trades?.filter((t) => now.getTime() - Date.parse(t.at) <= HOUR) ?? null;
  const hourUsd = lastHour?.reduce((s, t) => s + t.usd, 0) ?? 0;
  if (!lastHour || lastHour.length < 5 || hourUsd < MIN_HOUR_USD) add("sell_pressure", "unknown", "Selling in the last hour: not enough trading to tell");
  else {
    const sellPct = (lastHour.filter((t) => t.kind === "sell").reduce((s, t) => s + t.usd, 0) / hourUsd) * 100;
    lastHourSellPct = sellPct;
    add("sell_pressure", sellPct >= 80 ? "fail" : sellPct >= 65 ? "warn" : "pass", `Sells were ${pct(sellPct)} of the last hour's trading (${usd(hourUsd)})`);
  }

  // Pool age
  const poolAgeHours = pool?.createdAt ? (now.getTime() - Date.parse(pool.createdAt)) / HOUR : null;
  if (poolAgeHours == null || !Number.isFinite(poolAgeHours)) add("pool_age", "unknown", "Pool age: not enough data");
  else add("pool_age", poolAgeHours < 1 ? "fail" : poolAgeHours < 24 ? "warn" : "pass", `The main pool is ${ageText(poolAgeHours)} old`);

  // Turnover
  if (!(poolUsd > 0)) add("turnover", "unknown", "Trading vs pool size: not enough data");
  else {
    const turnover = m.volume24hUsd / poolUsd;
    add("turnover", turnover >= 10 ? "warn" : "pass", `24h trading is ${turnover >= 10 ? Math.round(turnover) : turnover.toFixed(1)}× the pool`);
  }

  // Holders over 7 days
  add("holders_trend", m.holderTrend7dPct == null ? "unknown" : m.holderTrend7dPct < 0 ? "warn" : "pass",
    m.holderTrend7dPct == null ? "Holders over 7 days: not enough data"
      : `Holders ${m.holderTrend7dPct < 0 ? "fell" : "grew"} ${pct(Math.abs(m.holderTrend7dPct))} in 7 days`);

  return {
    verdict: verdictOf(flags),
    flags,
    dumpRisk: dumpRisk(holders, poolUsd),
    safeSizeUsd: safeSize(poolUsd),
    pulse: { holders: m.holders, volume24hUsd: m.volume24hUsd, holderTrend7dPct: m.holderTrend7dPct, poolAgeHours },
    trading: trading(trades),
    lastHourSellPct,
  };
}

/** Base: the contract's powers. A missing reading is "unknown", never a pass. */
function evmFlags(c: Contract, add: (id: string, status: FlagStatus, text: string, source?: FlagSource) => void) {
  add("owner", c.owner === "active" ? "fail" : c.owner == null ? "unknown" : "pass",
    c.owner === "active" ? "The creator still controls the contract" : c.owner === "renounced" ? "Ownership renounced"
      : c.owner === "none" ? "The contract has no owner" : "Does the creator still control the contract? Not enough data", "rpc");
  add("upgradeable", c.upgradeable == null ? "unknown" : c.upgradeable ? "warn" : "pass",
    c.upgradeable == null ? "Can the contract's code be swapped? Not enough data"
      : c.upgradeable ? "The contract can be swapped for new code" : "The contract's code can't be swapped", "rpc");
  add("mint_function", c.mintFunction == null ? "unknown" : c.mintFunction ? "warn" : "pass",
    c.mintFunction == null ? "Can more be printed? Not enough data"
      : c.mintFunction ? "There may be a way to print more (a code check, not proof)" : "No standard mint function in the code", "rpc");
  add("honeypot", c.honeypot == null ? "unknown" : c.honeypot ? "fail" : "pass",
    c.honeypot == null ? "Can you sell it? Not enough data" : c.honeypot ? "CoinGecko flags it as a honeypot: you may not be able to sell" : "CoinGecko found no honeypot");
  // CoinGecko returns no tax or blacklist fields for Base (probe, 21 Dec), so we can't check them
  add("tax_blacklist", "unknown", "Sell tax or blacklist: not enough data");
}

const HIGH = new Set(["mint_authority", "freeze_authority", "permanent_delegate", "owner", "honeypot", "top10", "biggest_wallet", "developer", "sell_pressure"]);

export function verdictOf(flags: Flag[]): Risk["verdict"] {
  const fails = flags.filter((f) => f.status === "fail");
  const warns = flags.filter((f) => f.status === "warn");
  const high = fails.find((f) => HIGH.has(f.id));
  if (high) return { level: "High risk", headline: high.text };
  if (fails.length > 0) return { level: "Caution", headline: fails[0].text };
  if (warns.length >= 2) return { level: "Caution", headline: warns[0].text };
  return { level: "Lower risk", headline: "No red flags in the data we can see" };
}

function ageText(h: number): string {
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} minutes`;
  if (h < 48) return `${Math.round(h)} hours`;
  const d = Math.round(h / 24);
  return d < 60 ? `${d} days` : `${Math.round(d / 30)} months`;
}
