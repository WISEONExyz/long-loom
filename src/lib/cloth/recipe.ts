import bs58 from "bs58";
import type { TokenMetrics } from "./types";

/**
 * The on-chain recipe: everything needed to re-weave a cloth exactly.
 * Stored as Metaplex Core Attributes (string key/values) on the NFT itself.
 *
 * ENGINE_VERSION pins the weaving rules. If spec.ts / render.ts / reading.ts ever change
 * in a way that alters output, bump it and keep the old version's code path, so cloths
 * already minted still re-weave identically.
 */
export const ENGINE_VERSION = "1";

export interface Recipe {
  engine: string;
  date: string; // YYYY-MM-DD (UTC day), part of the weaving seed
  metrics: TokenMetrics;
  /** when the CoinGecko data was fetched (ISO). Provenance only — does not affect the cloth. */
  fetchedAt?: string;
  /** sha256 of the raw CoinGecko responses. Provenance only — does not affect the cloth. */
  sourceHash?: string;
}

/** The UTC day. Every "today" in the app uses this, so judges in any timezone see the same cloth. */
export const utcDay = (d = new Date()) => d.toISOString().slice(0, 10);

type Attr = { key: string; value: string };

const r2 = (n: number) => String(Math.round(n * 100) / 100);

// Compact provenance, so recipe + seal fit one Solana transaction (1232 bytes). Provenance only: no effect on the cloth.
// sourceHash: 64 hex chars in the app, 44 base58 chars on-chain. Old receipts stored hex and still read back.
const hashOut = (hex: string) => (/^[0-9a-f]{64}$/.test(hex) ? bs58.encode(Buffer.from(hex, "hex")) : hex);
const hashIn = (v: string) => (/^[0-9a-f]{64}$/.test(v) ? v : Buffer.from(bs58.decode(v)).toString("hex"));
const toSecond = (iso: string) => iso.replace(/\.\d+Z$/, "Z");
/** 8 significant figures: price isn't used by the weaving, only shown on the receipt. */
const price = (n: number) => String(Number(n.toPrecision(8)));

export function toAttributes({ engine, date, metrics: m, fetchedAt, sourceHash }: Recipe): Attr[] {
  const provenance: Attr[] = [];
  if (fetchedAt) provenance.push({ key: "fetchedAt", value: toSecond(fetchedAt) });
  if (sourceHash) provenance.push({ key: "sourceHash", value: hashOut(sourceHash) });
  // Solana recipes carry no chain attribute: they stay byte-for-byte as before (and under the 1232-byte transaction limit).
  const chain: Attr[] = m.chain ? [{ key: "chain", value: m.chain }] : [];
  return [
    ...provenance,
    ...chain,
    { key: "engine", value: engine },
    { key: "date", value: date },
    { key: "token", value: m.address },
    { key: "symbol", value: m.symbol },
    { key: "change24h", value: r2(m.change24hPct) },
    { key: "volume24h", value: String(Math.round(m.volume24hUsd)) },
    { key: "liquidity", value: String(Math.round(m.liquidityUsd)) },
    { key: "holders", value: String(m.holders) },
    { key: "top10exLP", value: r2(m.top10ExLpPct) },
    { key: "lp", value: r2(m.lpPct) },
    { key: "dev", value: m.devPct == null ? "" : r2(m.devPct) },
    { key: "trend7d", value: m.holderTrend7dPct == null ? "" : r2(m.holderTrend7dPct) },
    { key: "topShares", value: m.topHolderShares.slice(0, 10).map(r2).join(",") },
    { key: "price", value: price(m.priceUsd) },
  ];
}

export function fromAttributes(list: Attr[]): Recipe {
  const a = Object.fromEntries(list.map((x) => [x.key, x.value]));
  const n = (k: string) => Number(a[k] ?? 0);
  const opt = (k: string) => (a[k] === undefined || a[k] === "" ? null : Number(a[k]));
  return {
    engine: a.engine ?? "1",
    date: a.date,
    fetchedAt: a.fetchedAt || undefined,
    sourceHash: a.sourceHash ? hashIn(a.sourceHash) : undefined,
    metrics: {
      ...(a.chain === "base" ? { chain: "base" as const } : {}),
      address: a.token,
      symbol: a.symbol,
      priceUsd: n("price"),
      change24hPct: n("change24h"),
      volume24hUsd: n("volume24h"),
      liquidityUsd: n("liquidity"),
      holders: n("holders"),
      top10ExLpPct: n("top10exLP"),
      lpPct: n("lp"),
      devPct: opt("dev"),
      holderTrend7dPct: opt("trend7d"),
      topHolderShares: a.topShares ? a.topShares.split(",").map(Number) : [],
    },
  };
}

/** Round-trip live metrics through the recipe so the minted cloth equals the re-woven one. */
export function freeze(metrics: TokenMetrics, date: string, source?: { fetchedAt: string; hash: string }): Recipe {
  return fromAttributes(
    toAttributes({ engine: ENGINE_VERSION, date, metrics, fetchedAt: source?.fetchedAt, sourceHash: source?.hash }),
  );
}
