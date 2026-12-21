import "server-only";
import { weave } from "./cloth";
import { toMetrics } from "./cloth/metrics";
import { freeze, utcDay } from "./cloth/recipe";
import type { TokenMetrics } from "./cloth/types";
import { CHAIN, isAddressOn, type Chain } from "./chains";
import { getTokenMetrics, type RawBundle } from "./coingecko";
import { db } from "./supabase";

export type ReadingProblem = "bad_address" | "no_data" | "unavailable";

export class ReadingError extends Error {
  constructor(public problem: ReadingProblem, message: string) { super(message); }
}

/**
 * Today's reading for a token, exactly as it would be sealed: metrics go through freeze(),
 * so the page, the preview card and the sealed cloth all agree.
 * If CoinGecko is unavailable, falls back to the latest stored snapshot (stale = true).
 */
export async function todaysReading(token: string, chain: Chain = "solana") {
  if (!isAddressOn(chain, token)) throw new ReadingError("bad_address", `Not a ${CHAIN[chain].name} address`);
  const date = utcDay();
  let metrics: TokenMetrics;
  let fetchedAt: string | null = null;
  let raw: RawBundle;
  let stale = false;

  try {
    const live = await getTokenMetrics(token, chain);
    metrics = freeze(live.metrics, date, live.source).metrics;
    fetchedAt = live.source.fetchedAt;
    raw = live.source.raw;
  } catch (e) {
    const message = (e as Error).message;
    const snapshot = await latestSnapshot(token);
    if (!snapshot) {
      // CoinGecko answers 404 for tokens it doesn't track; "no on-chain data" comes from fetchRaw.
      const missing = /no on-chain data|CoinGecko 404/.test(message);
      throw new ReadingError(missing ? "no_data" : "unavailable", message);
    }
    metrics = freeze(toMetrics(token, snapshot.raw, chain), date).metrics;
    fetchedAt = snapshot.fetchedAt;
    raw = snapshot.raw;
    stale = true;
  }

  return { chain, date, metrics, fetchedAt, stale, raw, ...weave(metrics, date) };
}

// Token addresses can't collide across chains (base58 vs 0x…), so the token alone finds the snapshot.
async function latestSnapshot(token: string): Promise<{ raw: RawBundle; fetchedAt: string } | null> {
  try {
    const { data, error } = await db()
      .from("snapshots").select("raw, fetched_at").eq("token", token)
      .order("fetched_at", { ascending: false }).limit(1).maybeSingle();
    if (error || !data?.raw) return null;
    return { raw: data.raw as RawBundle, fetchedAt: data.fetched_at as string };
  } catch {
    return null;
  }
}
