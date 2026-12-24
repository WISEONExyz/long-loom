import "server-only";
import { byPlan } from "./cgPlan";
import { cg } from "./coingecko";

// "Is this the real one?" — every Solana token trading under a name, from CoinGecko only.
// At most 15 CoinGecko lookups per name: 2 pages of pool search + 1 batch token call + holders for up to 12.

export interface Copycat {
  address: string;
  name: string;
  symbol: string;
  image: string | null;
  /** age of the oldest pool we found for it */
  ageHours: number | null;
  holders: number | null;
  poolUsd: number;
  /** has a CoinGecko coin page (listed), the strongest "this is the known one" signal we have */
  listed: boolean;
}
export interface Copycats { query: string; real: Copycat | null; others: Copycat[]; fetchedAt: string }

type SearchPool = {
  attributes: { reserve_in_usd: string | null; pool_created_at: string | null };
  relationships: { base_token: { data: { id: string } } };
};
type Included = { id: string; type: string; attributes: { address: string; name: string; symbol: string; image_url: string | null; coingecko_coin_id: string | null } };
type Multi = { data?: { attributes: { address: string; total_reserve_in_usd: string | null; coingecko_coin_id: string | null } }[] };
type Info = { data?: { attributes?: { holders?: { count?: number | null } } } };

const HOLDER_LOOKUPS = 12;
/** Copycat lists change slowly: 6 hours on the free plan */
const DEMO_CACHE_S = 21_600;
const norm = (s: string) => s.toLowerCase().replace(/^\$/, "").replace(/[^a-z0-9]/g, "");

export function cleanName(q: string) {
  return q.trim().replace(/^\$/, "").slice(0, 40);
}

export async function findCopycats(query: string): Promise<Copycats> {
  const q = cleanName(query);
  const want = norm(q);
  if (!want) return { query: q, real: null, others: [], fetchedAt: new Date().toISOString() };

  const pages = await Promise.all([1, 2].map((page) =>
    cg<{ data?: SearchPool[]; included?: Included[] }>(
      `/onchain/search/pools?query=${encodeURIComponent(q)}&network=solana&include=base_token&page=${page}`, byPlan(600, DEMO_CACHE_S),
    ).catch(() => ({ data: [], included: [] }))));

  // Tokens whose symbol or name matches the query exactly (ignoring case, $ and punctuation)
  const tokens = new Map<string, Included["attributes"] & { ageHours: number | null; poolUsd: number }>();
  for (const p of pages) {
    const inc = new Map((p.included ?? []).filter((i) => i.type === "token").map((i) => [i.id, i.attributes]));
    for (const pool of p.data ?? []) {
      const t = inc.get(pool.relationships.base_token.data.id);
      if (!t || (norm(t.symbol) !== want && norm(t.name) !== want)) continue;
      const created = pool.attributes.pool_created_at ? Date.parse(pool.attributes.pool_created_at) : NaN;
      const age = Number.isFinite(created) ? (Date.now() - created) / 3_600_000 : null;
      const prev = tokens.get(t.address);
      tokens.set(t.address, {
        ...t,
        ageHours: prev?.ageHours != null && age != null ? Math.max(prev.ageHours, age) : (prev?.ageHours ?? age),
        poolUsd: Math.max(prev?.poolUsd ?? 0, Number(pool.attributes.reserve_in_usd ?? 0)),
      });
    }
  }
  if (tokens.size === 0) return { query: q, real: null, others: [], fetchedAt: new Date().toISOString() };

  // One batch call: total liquidity across all pools + listed status
  const addrs = [...tokens.keys()].slice(0, 30);
  const multi = await cg<Multi>(`/onchain/networks/solana/tokens/multi/${addrs.join(",")}`, byPlan(600, DEMO_CACHE_S)).catch(() => ({ data: [] }) as Multi);
  for (const m of multi.data ?? []) {
    const t = tokens.get(m.attributes.address);
    if (!t) continue;
    if (m.attributes.total_reserve_in_usd != null) t.poolUsd = Number(m.attributes.total_reserve_in_usd);
    t.coingecko_coin_id = m.attributes.coingecko_coin_id ?? t.coingecko_coin_id;
  }

  const list: Copycat[] = [...tokens.values()].map((t) => ({
    address: t.address, name: t.name, symbol: t.symbol, image: t.image_url && t.image_url !== "missing.png" ? t.image_url : null,
    ageHours: t.ageHours, holders: null, poolUsd: t.poolUsd, listed: !!t.coingecko_coin_id,
  }));
  list.sort((a, b) => Number(b.listed) - Number(a.listed) || b.poolUsd - a.poolUsd);

  // Holder counts for the top ones (one lookup each)
  await Promise.all(list.slice(0, byPlan(HOLDER_LOOKUPS, 3)).map(async (c) => {
    const info = await cg<Info>(`/onchain/networks/solana/tokens/${c.address}/info`, byPlan(600, DEMO_CACHE_S)).catch(() => null);
    c.holders = info?.data?.attributes?.holders?.count ?? null;
  }));

  // "real" only when exactly one is listed: we never guess between two listed tokens or pick by size alone
  const listed = list.filter((c) => c.listed);
  const real = listed.length === 1 ? listed[0] : null;
  return { query: q, real, others: list.filter((c) => c !== real), fetchedAt: new Date().toISOString() };
}

/** Cheap version for the verdict page and reading API: one search call (cached 10 min). */
export async function copycatSummary(symbol: string, address: string): Promise<{ others: number; realIsListed: boolean } | null> {
  const want = norm(symbol);
  if (!want) return null;
  try {
    const p = await cg<{ data?: SearchPool[]; included?: Included[] }>(
      `/onchain/search/pools?query=${encodeURIComponent(cleanName(symbol))}&network=solana&include=base_token&page=1`, byPlan(600, DEMO_CACHE_S));
    const seen = new Map<string, boolean>();
    for (const i of p.included ?? []) if (i.type === "token" && (norm(i.attributes.symbol) === want || norm(i.attributes.name) === want)) seen.set(i.attributes.address, !!i.attributes.coingecko_coin_id);
    const realIsListed = seen.get(address) ?? false;
    seen.delete(address);
    return { others: seen.size, realIsListed };
  } catch {
    return null;
  }
}
