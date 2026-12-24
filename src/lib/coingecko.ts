import "server-only";
import { SOLANA_ADDRESS } from "./address";
import { createHash } from "node:crypto";
import { cgPlan } from "./cgPlan";
import { toMetrics, type RawHoldersChart, type RawInfo, type RawOhlcv, type RawToken, type RawTopHolders } from "./cloth/metrics";
import type { TokenMetrics } from "./cloth/types";

// Server-only. The key never reaches the browser; importing this from a client component fails the build.
const NET = "solana";
/** Shortest cache on the free plan, to stay inside its monthly calls */
const DEMO_CACHE_S = 900;

export { SOLANA_ADDRESS };

export type RawBundle = { token: RawToken; info: RawInfo; top: RawTopHolders; chart: RawHoldersChart; hourly: RawOhlcv };
export interface Source { fetchedAt: string; hash: string; raw: RawBundle }

async function cgFetch(path: string, revalidate: number): Promise<Response> {
  const { demo, base, header, keyName } = cgPlan();
  const key = process.env[keyName];
  if (!key) throw new Error(`${keyName} is not set`);
  const res = await fetch(base + path, {
    headers: { accept: "application/json", [header]: key },
    next: { revalidate: demo ? Math.max(revalidate, DEMO_CACHE_S) : revalidate },
  });
  if (!res.ok) throw new Error(`CoinGecko ${res.status} on ${path.split("?")[0]}`);
  return res;
}

export async function cg<T>(path: string, revalidate = 300): Promise<T> {
  return (await cgFetch(path, revalidate)).json() as Promise<T>;
}

/** sha256 of the raw responses — stored on-chain so a sealed recipe can be traced to its source data. */
export const hashRaw = (raw: RawBundle) => createHash("sha256").update(JSON.stringify(raw)).digest("hex");

export async function fetchRaw(address: string): Promise<Source> {
  if (!SOLANA_ADDRESS.test(address)) throw new Error("Not a Solana token address");
  const t = `/onchain/networks/${NET}/tokens/${address}`;
  if (cgPlan().demo) return fetchRawDemo(address, t);
  const [token, info, top, chart, hourly] = await Promise.all([
    cg<RawToken>(t),
    cg<RawInfo>(`${t}/info`, 900),
    cg<RawTopHolders>(`${t}/top_holders?holders=10`, 900),
    cg<RawHoldersChart>(`${t}/holders_chart?days=7`, 3600),
    cg<RawOhlcv>(`${t}/ohlcv/hour?aggregate=1&limit=24`),
  ]);
  if (!token.data) throw new Error("CoinGecko has no on-chain data for this token");
  const raw = { token, info, top, chart, hourly };
  return { fetchedAt: new Date().toISOString(), hash: hashRaw(raw), raw };
}

/**
 * The free plan has no holder list, holder history or token candles. The first two stay empty, which reads as
 * "not enough data". The 24h change comes from the deepest pool's candles, priced in this token.
 */
async function fetchRawDemo(address: string, t: string): Promise<Source> {
  const [res, info, hourly] = await Promise.all([
    cgFetch(t, 300),
    cg<RawInfo>(`${t}/info`, 900),
    topPool(address).then((p) => (p ? cg<RawOhlcv>(`/onchain/networks/${NET}/pools/${p.address}/ohlcv/hour?aggregate=1&limit=24&token=${address}`) : {})),
  ]);
  const token = (await res.json()) as RawToken;
  if (!token.data) throw new Error("CoinGecko has no on-chain data for this token");
  const raw: RawBundle = { token, info, top: {}, chart: {}, hourly };
  // Answers are cached for longer here, so record when CoinGecko sent this one
  const sent = Date.parse(res.headers.get("date") ?? "");
  return { fetchedAt: (Number.isFinite(sent) ? new Date(sent) : new Date()).toISOString(), hash: hashRaw(raw), raw };
}

export async function getTokenMetrics(address: string): Promise<{ metrics: TokenMetrics; source: Source }> {
  const source = await fetchRaw(address);
  return { metrics: toMetrics(address, source.raw), source };
}

// ---- Market: the top pool and its recent trades (for the verdict, not the cloth) ----

interface RawPool { attributes?: { address?: string; pool_created_at?: string | null; reserve_in_usd?: string | null } }
interface RawTrade { attributes?: { kind?: string; volume_in_usd?: string; tx_from_address?: string; block_timestamp?: string; is_anomalous?: boolean } }

export interface Market {
  pool: { address: string; createdAt: string | null; reserveUsd: number | null } | null;
  trades: { kind: "buy" | "sell"; usd: number; wallet: string; at: string }[] | null;
}

/** Deepest pool of the token, or null when CoinGecko lists none. */
async function topPool(address: string): Promise<Market["pool"]> {
  const pools = await cg<{ data?: RawPool[] }>(`/onchain/networks/${NET}/tokens/${address}/pools?page=1`, 300);
  const best = (pools.data ?? [])
    .map((p) => p.attributes ?? {})
    .filter((a) => a.address)
    .sort((a, b) => (parseFloat(b.reserve_in_usd ?? "0") || 0) - (parseFloat(a.reserve_in_usd ?? "0") || 0))[0];
  return best ? { address: best.address!, createdAt: best.pool_created_at ?? null, reserveUsd: parseFloat(best.reserve_in_usd ?? "") || null } : null;
}

/** Deepest pool of the token and its last trades (CoinGecko returns up to 300 from the last 24h). Never throws. */
export async function fetchMarket(address: string): Promise<Market> {
  if (!SOLANA_ADDRESS.test(address)) return { pool: null, trades: null };
  let pool: Market["pool"] = null;
  try {
    pool = await topPool(address);
  } catch (e) {
    console.error("pools failed", address, (e as Error).message);
  }
  if (!pool) return { pool, trades: null };
  try {
    const res = await cg<{ data?: RawTrade[] }>(`/onchain/networks/${NET}/pools/${pool.address}/trades`, 120);
    const trades = (res.data ?? [])
      .map((t) => t.attributes ?? {})
      .filter((a) => !a.is_anomalous && (a.kind === "buy" || a.kind === "sell") && a.tx_from_address && a.block_timestamp)
      .map((a) => ({ kind: a.kind as "buy" | "sell", usd: parseFloat(a.volume_in_usd ?? "0") || 0, wallet: a.tx_from_address!, at: a.block_timestamp! }));
    return { pool, trades };
  } catch (e) {
    console.error("trades failed", address, (e as Error).message);
    return { pool, trades: null };
  }
}

/** A DexScreener link carries a pool address: find the token it trades. null if it isn't a pool. */
export async function poolToken(address: string): Promise<string | null> {
  if (!SOLANA_ADDRESS.test(address)) return null;
  try {
    const r = await cg<{ data?: { relationships?: { base_token?: { data?: { id?: string } } } } }>(`/onchain/networks/${NET}/pools/${address}`, 3600);
    const id = r.data?.relationships?.base_token?.data?.id?.replace(/^solana_/, "");
    return id && SOLANA_ADDRESS.test(id) && id !== address ? id : null;
  } catch {
    return null;
  }
}
