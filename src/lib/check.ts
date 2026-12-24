import "server-only";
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
export async function todaysCheck(token: string) {
  const [reading, market, mint] = await Promise.all([todaysReading(token), fetchMarket(token), getMintInfo(token)]);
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
      label: h.label,
      pct: parseFloat(h.percentage) || 0,
      valueUsd: h.value != null && Number.isFinite(parseFloat(h.value)) ? parseFloat(h.value) : null,
    }));

  const risk = assess({ metrics: reading.metrics, holders, authorities, pool: market.pool, trades: market.trades, now: new Date() });
  // CoinGecko's own figure counts every kind of wallet, pools included. Shown with that label, never used in the verdict.
  const share = parseFloat(String(info?.holders?.distribution_percentage?.top_10 ?? ""));
  const top10WithPoolPct = reading.metrics.top10ExLpPct == null && Number.isFinite(share) ? share : null;

  return { ...reading, top10WithPoolPct, holders, authorities, pool: market.pool, risk };
}

export type Check = Awaited<ReturnType<typeof todaysCheck>>;
