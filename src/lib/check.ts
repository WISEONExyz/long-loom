import "server-only";
import { isPoolLabel, type Chain } from "./chains";
import { fetchMarket } from "./coingecko";
import { assess, type Authorities, type Holder } from "./risk";
import { getMintInfo } from "./rpc";
import { todaysReading } from "./today";

const yesNo = (v: string | null | undefined): Authorities["mint"] =>
  v === "yes" ? "active" : v === "no" ? "revoked" : null;

/**
 * Everything the Reading page shows: today's cloth + verdict.
 * CoinGecko is the source; the RPC only fills authorities CoinGecko doesn't know and adds Token-2022 extensions.
 * Throws ReadingError (from todaysReading) when there is no reading at all.
 */
export async function todaysCheck(token: string, chain: Chain = "solana") {
  const [reading, market, mint] = await Promise.all([
    todaysReading(token, chain),
    fetchMarket(token, chain),
    chain === "solana" ? getMintInfo(token) : Promise.resolve(null), // Base contract checks come with the EVM RPC (Phase 2)
  ]);
  const info = reading.raw.info.data?.attributes;

  let authorities: Authorities = {
    mint: yesNo(info?.mint_authority),
    freeze: yesNo(info?.freeze_authority),
    source: "coingecko",
    permanentDelegate: mint ? mint.permanentDelegate != null : null,
    transferFeePct: mint?.transferFeePct ?? null,
  };
  if ((authorities.mint == null || authorities.freeze == null) && mint) {
    authorities = {
      ...authorities,
      mint: mint.mintAuthority ? "active" : "revoked",
      freeze: mint.freezeAuthority ? "active" : "revoked",
      source: "rpc",
    };
  }

  const holders: Holder[] = [...(reading.raw.top.data?.attributes?.holders ?? [])]
    .sort((a, b) => a.rank - b.rank)
    .map((h) => ({
      address: h.address ?? "",
      // risk.ts knows pools as "LP"; on Base, Uniswap v4 and Aerodrome pools carry other labels
      label: chain !== "solana" && isPoolLabel(chain, h.label) ? "LP" : h.label,
      pct: parseFloat(h.percentage) || 0,
      valueUsd: h.value != null && Number.isFinite(parseFloat(h.value)) ? parseFloat(h.value) : null,
    }));

  const risk = assess({ metrics: reading.metrics, holders, authorities, pool: market.pool, trades: market.trades, now: new Date() });
  return { ...reading, holders, authorities, pool: market.pool, risk };
}

export type Check = Awaited<ReturnType<typeof todaysCheck>>;
