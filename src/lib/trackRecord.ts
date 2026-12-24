import "server-only";
import { thenVsNow, median, type Row } from "./caller";
import { cacheLife } from "next/cache";
import { byPlan, cgPlan } from "./cgPlan";
import { cg } from "./coingecko";
import type { RiskLevel } from "./risk";
import { cluster } from "./solana";
import { db } from "./supabase";

// "How did past verdicts age?" Built only from minted seals at least 24 h old: the sealed recipe is the "then",
// CoinGecko now is the "now". No gaps filled, nothing estimated: a level with fewer than MIN_SAMPLE seals
// shows its count and "not enough sealed readings yet".

export const MIN_SAMPLE = 5;
export const MIN_AGE_HOURS = 24;
const HOLDER_LOOKUPS = 40;
export const LEVELS: RiskLevel[] = ["High risk", "Caution", "Lower risk"];

export interface LevelRecord {
  level: RiskLevel;
  count: number;
  enough: boolean;
  medianPriceChangePct: number | null;
  poolGonePct: number | null;
  holdersFallingPct: number | null;
  /** how many seals each figure is based on (some may lack a price or holder count) */
  basis: { price: number; pool: number; holders: number };
}
export interface TrackRecord { levels: LevelRecord[]; fetchedAt: string; minSample: number; minAgeHours: number }

type Info = { data?: { attributes?: { holders?: { count?: number | null } } } };
const share = (n: number, d: number) => (d ? Math.round((n / d) * 1000) / 10 : null);

export async function trackRecord(): Promise<TrackRecord> {
  const cutoff = new Date(Date.now() - MIN_AGE_HOURS * 3_600_000).toISOString();
  const r = await db().from("mints").select("asset, token, date, verdict, caller, caller_link, source_hash")
    .eq("status", "minted").eq("cluster", cluster()).not("asset", "is", null).not("verdict", "is", null)
    .lte("created_at", cutoff).order("created_at", { ascending: false }).limit(300);
  if (r.error) throw new Error(`Supabase track record failed: ${r.error.message}`);
  const calls = await thenVsNow((r.data ?? []) as Row[]);

  // Holders now: one CoinGecko lookup per token (cached 1 h), capped
  const holdersNow = new Map<string, number>();
  const tokens = [...new Set(calls.filter((c) => c.holdersThen != null).map((c) => c.token))].slice(0, byPlan(HOLDER_LOOKUPS, 10));
  await Promise.all(tokens.map(async (t) => {
    const info = await cg<Info>(`/onchain/networks/solana/tokens/${t}/info`, byPlan(3600, 86_400)).catch(() => null);
    const n = info?.data?.attributes?.holders?.count;
    if (n != null) holdersNow.set(t, n);
  }));

  const levels = LEVELS.map((level): LevelRecord => {
    const mine = calls.filter((c) => c.verdict === level);
    const changes = mine.map((c) => c.changePct).filter((x): x is number => x != null);
    const pools = mine.filter((c) => c.alive != null);
    const holders = mine.filter((c) => c.holdersThen != null && holdersNow.has(c.token));
    const enough = mine.length >= MIN_SAMPLE;
    return {
      level,
      count: mine.length,
      enough,
      medianPriceChangePct: enough ? median(changes) : null,
      poolGonePct: enough ? share(pools.filter((c) => c.alive === false).length, pools.length) : null,
      holdersFallingPct: enough ? share(holders.filter((c) => holdersNow.get(c.token)! < c.holdersThen!).length, holders.length) : null,
      basis: { price: changes.length, pool: pools.length, holders: holders.length },
    };
  });
  return { levels, fetchedAt: new Date().toISOString(), minSample: MIN_SAMPLE, minAgeHours: MIN_AGE_HOURS };
}

/** For pages: the same record, cached for about an hour (a day on the free plan) so the verdict page doesn't rebuild it per visit. */
export async function cachedTrackRecord(): Promise<TrackRecord> {
  "use cache";
  if (cgPlan().demo) cacheLife("days");
  else cacheLife("hours");
  return trackRecord();
}
