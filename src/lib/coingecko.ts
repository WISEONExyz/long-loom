import "server-only";
import { SOLANA_ADDRESS } from "./address";
import { createHash } from "node:crypto";
import { toMetrics, type RawHoldersChart, type RawInfo, type RawOhlcv, type RawToken, type RawTopHolders } from "./cloth/metrics";
import type { TokenMetrics } from "./cloth/types";

// Server-only. The key never reaches the browser; importing this from a client component fails the build.
const BASE = "https://pro-api.coingecko.com/api/v3";
const NET = "solana";

export { SOLANA_ADDRESS };

export type RawBundle = { token: RawToken; info: RawInfo; top: RawTopHolders; chart: RawHoldersChart; hourly: RawOhlcv };
export interface Source { fetchedAt: string; hash: string; raw: RawBundle }

async function cg<T>(path: string, revalidate = 300): Promise<T> {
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

export async function fetchRaw(address: string): Promise<Source> {
  if (!SOLANA_ADDRESS.test(address)) throw new Error("Not a Solana token address");
  const t = `/onchain/networks/${NET}/tokens/${address}`;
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

export async function getTokenMetrics(address: string): Promise<{ metrics: TokenMetrics; source: Source }> {
  const source = await fetchRaw(address);
  return { metrics: toMetrics(address, source.raw), source };
}
