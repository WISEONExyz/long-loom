import "server-only";
import { cacheLife } from "next/cache";
import { fetchPool, fetchUsdtIn, findLaunch } from "./bsc";
import { KNOWN_TOKENS, MST_PAIR, savedPools, SNAPSHOT_AT } from "./proven";
import { readMarket, type Market, type RawGoPlus, type RawPools, type RawToken } from "./status";
import type { Pool } from "./trail";

// Live data for /bnb. Free sources only: CoinGecko's Demo plan, GoPlus and public BNB nodes.
// CG_DEMO_API_KEY is optional: without it the pool size is unknown and the page says so.

/** Every token costs 2 CoinGecko calls, out of 10,000 a month shared with the Solana app */
const MARKET_CACHE_S = 1_800;

async function getJson<T>(url: string, headers: Record<string, string> = {}): Promise<T | null> {
  try {
    const res = await fetch(url, { headers: { accept: "application/json", ...headers }, next: { revalidate: MARKET_CACHE_S }, signal: AbortSignal.timeout(10_000) });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

/** Anything a source doesn't answer stays null. Never throws. */
export async function getMarket(token: string): Promise<Market> {
  const key = process.env.CG_DEMO_API_KEY?.trim();
  const cg = <T,>(path: string) => (key ? getJson<T>(`https://api.coingecko.com/api/v3/onchain/networks/bsc/tokens/${path}`, { "x-cg-demo-api-key": key }) : null);
  const [info, pools, goplus] = await Promise.all([
    cg<RawToken>(token),
    cg<RawPools>(`${token}/pools?page=1`),
    getJson<{ result?: Record<string, RawGoPlus> | null }>(`https://api.gopluslabs.io/api/v1/token_security/56?contract_addresses=${token}`),
  ]);
  return readMarket(info, pools, goplus?.result?.[token] ?? null);
}

async function livePools(): Promise<{ pools: Pool[]; at: string }> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 600, expire: 3_600 });
  const saved = savedPools();
  const pools = await Promise.all([...saved].map(async ([token, pool]) => {
    const add = KNOWN_TOKENS.find((k) => k.token === token)?.poolAdd;
    if (!add) return { ...pool, left: await fetchUsdtIn(MST_PAIR) };
    const live = await fetchPool(token, add);
    if (!live) throw new Error(`Pool of ${token} not read`);
    return live;
  }));
  return { pools, at: new Date().toISOString() };
}

/** Pools of the proven tokens now, or as we last saved them when the nodes don't answer. */
export async function getPools(): Promise<{ pools: Map<string, Pool>; at: string; live: boolean }> {
  try {
    const { pools, at } = await livePools();
    return { pools: new Map(pools.map((p) => [p.token.toLowerCase(), p])), at, live: true };
  } catch (e) {
    console.error("BNB pools not read", (e as Error).message);
    return { pools: savedPools(), at: SNAPSHOT_AT, live: false };
  }
}

async function launchOf(token: string) {
  "use cache";
  cacheLife("max"); // a launch never changes
  return findLaunch(token);
}

/** undefined = couldn't look it up; null = not a contract */
export async function getLaunch(token: string): Promise<{ hash: string; from: string } | null | undefined> {
  try { return await launchOf(token); } catch (e) { console.error("launch not found", token, (e as Error).message); return undefined; }
}
