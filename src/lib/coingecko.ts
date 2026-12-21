import "server-only";
import { SOLANA_ADDRESS } from "./address";
import { CHAIN, isAddressOn, type Chain } from "./chains";
import { createHash } from "node:crypto";
import { toMetrics, type RawHoldersChart, type RawInfo, type RawOhlcv, type RawToken, type RawTopHolders } from "./cloth/metrics";
import type { TokenMetrics } from "./cloth/types";

// Server-only. The key never reaches the browser; importing this from a client component fails the build.
const BASE = "https://pro-api.coingecko.com/api/v3";
// Every helper takes a chain; the default is Solana so older callers keep working unchanged.
const net = (chain: Chain) => CHAIN[chain].network;

export { SOLANA_ADDRESS };

export type RawBundle = { token: RawToken; info: RawInfo; top: RawTopHolders; chart: RawHoldersChart; hourly: RawOhlcv };
export interface Source { fetchedAt: string; hash: string; raw: RawBundle }

export async function cg<T>(path: string, revalidate = 300): Promise<T> {
  const key = process.env.CG_API_KEY;
  if (!key) throw new Error("CG_API_KEY is not set");
  const res = await fetch(BASE + path, {
    headers: { accept: "application/json", "x-cg-pro-api-key": key },
    next: { revalidate },
  });
  if (!res.ok) throw new Error(`CoinGecko ${res.status} on ${path.split("?")[0]}`);
  return res.json() as Promise<T>;
}

/** sha256 of the raw responses — stored on-chain so a sealed recipe can be traced to its source data. */
export const hashRaw = (raw: RawBundle) => createHash("sha256").update(JSON.stringify(raw)).digest("hex");

export async function fetchRaw(address: string, chain: Chain = "solana"): Promise<Source> {
  if (!isAddressOn(chain, address)) throw new Error(`Not a ${CHAIN[chain].name} token address`);
  const t = `/onchain/networks/${net(chain)}/tokens/${address}`;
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

export async function getTokenMetrics(address: string, chain: Chain = "solana"): Promise<{ metrics: TokenMetrics; source: Source }> {
  const source = await fetchRaw(address, chain);
  return { metrics: toMetrics(address, source.raw, chain), source };
}

// ---- Market: the top pool and its recent trades (for the verdict, not the cloth) ----

interface RawPool { attributes?: { address?: string; pool_created_at?: string | null; reserve_in_usd?: string | null } }
interface RawTrade { attributes?: { kind?: string; volume_in_usd?: string; tx_from_address?: string; block_timestamp?: string; is_anomalous?: boolean } }

export interface Market {
  pool: { address: string; createdAt: string | null; reserveUsd: number | null } | null;
  trades: { kind: "buy" | "sell"; usd: number; wallet: string; at: string }[] | null;
}

/** Deepest pool of the token and its last trades (CoinGecko returns up to 300 from the last 24h). Never throws. */
export async function fetchMarket(address: string, chain: Chain = "solana"): Promise<Market> {
  if (!isAddressOn(chain, address)) return { pool: null, trades: null };
  let pool: Market["pool"] = null;
  try {
    const pools = await cg<{ data?: RawPool[] }>(`/onchain/networks/${net(chain)}/tokens/${address}/pools?page=1`, 300);
    const best = (pools.data ?? [])
      .map((p) => p.attributes ?? {})
      .filter((a) => a.address)
      .sort((a, b) => (parseFloat(b.reserve_in_usd ?? "0") || 0) - (parseFloat(a.reserve_in_usd ?? "0") || 0))[0];
    if (best) pool = { address: best.address!, createdAt: best.pool_created_at ?? null, reserveUsd: parseFloat(best.reserve_in_usd ?? "") || null };
  } catch (e) {
    console.error("pools failed", address, (e as Error).message);
  }
  if (!pool) return { pool, trades: null };
  try {
    const res = await cg<{ data?: RawTrade[] }>(`/onchain/networks/${net(chain)}/pools/${pool.address}/trades`, 120);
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
export async function poolToken(address: string, chain: Chain = "solana"): Promise<string | null> {
  if (!isAddressOn(chain, address)) return null;
  try {
    const r = await cg<{ data?: { relationships?: { base_token?: { data?: { id?: string } } } } }>(`/onchain/networks/${net(chain)}/pools/${address}`, 3600);
    const id = r.data?.relationships?.base_token?.data?.id?.replace(new RegExp(`^${net(chain)}_`), "");
    return id && isAddressOn(chain, id) && id.toLowerCase() !== address.toLowerCase() ? id : null;
  } catch {
    return null;
  }
}
