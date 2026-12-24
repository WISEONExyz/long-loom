import "server-only";
import { byPlan } from "./cgPlan";
import { cg } from "./coingecko";
import { CALLER } from "./sealMessage";
import { cluster } from "./solana";
import { db } from "./supabase";

// A caller's record: every minted seal that named them, then (sealed snapshot) vs now (CoinGecko).
// Numbers only. "Still alive" = its pools hold at least $1,000 today.

export const ALIVE_USD = 1000;

export interface Call {
  asset: string; token: string; symbol: string | null; date: string; verdict: string | null; callerLink: string | null;
  priceThen: number | null; priceNow: number | null; changePct: number | null; poolNow: number | null; alive: boolean | null;
  holdersThen: number | null;
}
export interface CallerRecord {
  handle: string;
  calls: Call[];
  stats: { calls: number; highRiskPct: number | null; medianChangePct: number | null; alivePct: number | null; priced: number };
  fetchedAt: string;
}

export type Row = { asset: string; token: string; date: string; verdict: string | null; caller: string; caller_link: string | null; source_hash: string | null };
type Snap = { source_hash: string; symbol: string | null; price: string | null; holders: string | null };
type Multi = { data?: { attributes: { address: string; price_usd: string | null; total_reserve_in_usd: string | null } }[] };

export const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b), m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const pct = (n: number, d: number) => (d ? Math.round((n / d) * 1000) / 10 : null);

/** Then-vs-now for a set of minted seals. Shared with the track record. */
export async function thenVsNow(rows: Row[]): Promise<Call[]> {
  const hashes = [...new Set(rows.map((r) => r.source_hash).filter((h): h is string => !!h))];
  const snaps = new Map<string, Snap>();
  if (hashes.length) {
    const s = await db().from("snapshots")
      .select("source_hash, symbol:raw->token->data->attributes->>symbol, price:raw->token->data->attributes->>price_usd, holders:raw->info->data->attributes->holders->>count")
      .in("source_hash", hashes);
    if (s.error) throw new Error(`Supabase snapshots failed: ${s.error.message}`);
    for (const x of (s.data ?? []) as unknown as Snap[]) snaps.set(x.source_hash, x);
  }
  const now = new Map<string, { price: number | null; pool: number | null }>();
  const answered = new Set<string>(); // tokens whose batch call succeeded: only those can be called gone
  const tokens = [...new Set(rows.map((r) => r.token))];
  for (let i = 0; i < tokens.length; i += 30) { // CoinGecko batch limit
    const batch = tokens.slice(i, i + 30);
    const m = await cg<Multi>(`/onchain/networks/solana/tokens/multi/${batch.join(",")}`, byPlan(300, 3600)).catch(() => null);
    if (!m) continue;
    batch.forEach((t) => answered.add(t));
    for (const t of m.data ?? []) now.set(t.attributes.address, {
      price: t.attributes.price_usd != null ? Number(t.attributes.price_usd) : null,
      pool: t.attributes.total_reserve_in_usd != null ? Number(t.attributes.total_reserve_in_usd) : null,
    });
  }
  return rows.map((r) => {
    const snap = r.source_hash ? snaps.get(r.source_hash) : undefined;
    const then = snap?.price != null ? Number(snap.price) : null;
    const n = now.get(r.token);
    const priceNow = n?.price ?? null;
    return {
      asset: r.asset, token: r.token, symbol: snap?.symbol ?? null, date: r.date, verdict: r.verdict, callerLink: r.caller_link,
      priceThen: then, priceNow,
      changePct: then && priceNow != null ? ((priceNow - then) / then) * 100 : null,
      poolNow: n?.pool ?? null,
      holdersThen: snap?.holders != null ? Number(snap.holders) : null,
      // a token CoinGecko no longer returns at all counts as gone
      alive: n ? (n.pool ?? 0) >= ALIVE_USD : answered.has(r.token) ? false : null,
    };
  });
}

export function cleanHandle(h: string) {
  const s = decodeURIComponent(h).trim().replace(/^@/, "");
  return CALLER.test(s) ? s : null;
}

export async function callerRecord(handle: string): Promise<CallerRecord> {
  const r = await db().from("mints").select("asset, token, date, verdict, caller, caller_link, source_hash")
    .eq("status", "minted").eq("cluster", cluster()).ilike("caller", handle.replace(/_/g, "\\_")).not("asset", "is", null) // ilike: case-insensitive; "_" escaped (LIKE wildcard)
    .order("date", { ascending: false }).limit(100);
  if (r.error) throw new Error(`Supabase caller failed: ${r.error.message}`);
  const calls = await thenVsNow((r.data ?? []) as Row[]);
  const changes = calls.map((c) => c.changePct).filter((x): x is number => x != null);
  const known = calls.filter((c) => c.alive != null);
  return {
    handle,
    calls,
    stats: {
      calls: calls.length,
      highRiskPct: pct(calls.filter((c) => c.verdict === "High risk").length, calls.filter((c) => c.verdict).length),
      medianChangePct: median(changes),
      alivePct: pct(known.filter((c) => c.alive).length, known.length),
      priced: changes.length,
    },
    fetchedAt: new Date().toISOString(),
  };
}
