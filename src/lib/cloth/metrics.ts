import type { TokenMetrics } from "./types";

// Raw response shapes (only the fields we use), confirmed by the 7 Dec probe.
export interface RawToken { data?: { attributes?: { symbol?: string; name?: string; price_usd?: string; volume_usd?: { h24?: string }; total_reserve_in_usd?: string } } }
export interface RawInfo { data?: { attributes?: { holders?: { count?: number; distribution_percentage?: { top_10?: string | number } }; developer_holding_percentage?: string | number | null; mint_authority?: string | null; freeze_authority?: string | null } } }
export interface RawTopHolders { data?: { attributes?: { holders?: { rank: number; address?: string; label: string | null; percentage: string; value?: string | null }[] } } }
export interface RawHoldersChart { data?: { attributes?: { token_holders_list?: [string | number, number][] } } }
export interface RawOhlcv { data?: { attributes?: { ohlcv_list?: [number, number, number, number, number, number][] } } }

const num = (v: unknown): number | null => {
  const n = typeof v === "string" ? parseFloat(v) : typeof v === "number" ? v : NaN;
  return Number.isFinite(n) ? n : null;
};

/** ohlcv_list is newest-first: [ts, open, high, low, close, volume] */
export function changeFromCandles(list: [number, number, number, number, number, number][] | undefined): number {
  if (!list || list.length === 0) return 0;
  const newest = list[0];
  const oldest = list[list.length - 1];
  const open = oldest[1];
  const close = newest[4];
  return open > 0 ? ((close - open) / open) * 100 : 0;
}

export function toMetrics(
  address: string,
  raw: { token: RawToken; info: RawInfo; top: RawTopHolders; chart: RawHoldersChart; hourly: RawOhlcv },
): TokenMetrics {
  const ta = raw.token.data?.attributes ?? {};
  const ia = raw.info.data?.attributes ?? {};
  const list = raw.top.data?.attributes?.holders ?? [];

  const lpPct = list.filter((h) => h.label === "LP").reduce((s, h) => s + (num(h.percentage) ?? 0), 0);
  const nonLp = list.filter((h) => h.label !== "LP").map((h) => num(h.percentage) ?? 0);
  // Without the list we can't tell pools from people, so CoinGecko's own top-10 figure (which may include the pool) isn't used
  const known = list.length > 0;
  const top10All = num(ia.holders?.distribution_percentage?.top_10) ?? list.reduce((s, h) => s + (num(h.percentage) ?? 0), 0);

  const pts = raw.chart.data?.attributes?.token_holders_list ?? [];
  let holderTrend7dPct: number | null = null;
  if (pts.length >= 2) {
    const sorted = [...pts].sort((a, b) => Number(new Date(a[0])) - Number(new Date(b[0])));
    const first = sorted[0][1];
    const last = sorted[sorted.length - 1][1];
    holderTrend7dPct = first > 0 ? ((last - first) / first) * 100 : null;
  }

  return {
    address,
    symbol: ta.symbol ?? "???",
    name: ta.name,
    priceUsd: num(ta.price_usd) ?? 0,
    change24hPct: changeFromCandles(raw.hourly.data?.attributes?.ohlcv_list),
    volume24hUsd: num(ta.volume_usd?.h24) ?? 0,
    liquidityUsd: num(ta.total_reserve_in_usd) ?? 0,
    holders: ia.holders?.count ?? 0,
    top10ExLpPct: known ? Math.max(0, top10All - lpPct) : null,
    lpPct: known ? lpPct : null,
    devPct: num(ia.developer_holding_percentage),
    holderTrend7dPct,
    topHolderShares: nonLp.sort((a, b) => b - a),
  };
}
