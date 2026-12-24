// Dead, Dying, Alive or Not enough data. Pure. The limits are our own choice, and the page says so.
export type Status = "Dead" | "Dying" | "Alive" | "Not enough data";
export type Market = {
  name: string | null;
  symbol: string | null;
  poolUsd: number | null;
  trades24h: number | null;
  honeypot: boolean | null;
  /** 0 to 1 */
  sellTax: number | null;
};

export const DEAD_POOL_USD = 1_000;
export const DYING_POOL_USD = 10_000;
export const DYING_SELL_TAX = 0.1;

export type RawToken = { data?: { attributes?: { name?: string; symbol?: string; total_reserve_in_usd?: string | null; volume_usd?: { h24?: string | null } } } };
export type RawPools = { data?: unknown[] };
export type RawGoPlus = { token_name?: string; token_symbol?: string; is_honeypot?: string; sell_tax?: string };

/** An empty value means unknown, not zero. */
const num = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
};
const label = (v: string | undefined) => v?.trim().slice(0, 40) || null;

export function readMarket(token: RawToken | null, pools: RawPools | null, goplus: RawGoPlus | null): Market {
  const t = token?.data?.attributes;
  let trades: number | null = null;
  if (pools?.data?.length) {
    const each = pools.data.map((p) => (p as { attributes?: { transactions?: { h24?: { buys?: number; sells?: number } } } }).attributes?.transactions?.h24);
    if (each.every((h) => h && num(h.buys) !== null && num(h.sells) !== null)) trades = each.reduce((sum, h) => sum + h!.buys! + h!.sells!, 0);
    // Volume with no listed trades means some pool isn't in the list
    if (trades === 0 && num(t?.volume_usd?.h24) !== 0) trades = null;
  }
  return {
    name: label(t?.name) ?? label(goplus?.token_name),
    symbol: label(t?.symbol) ?? label(goplus?.token_symbol),
    // The token's total. A single pool's figure can stay high long after the pool is emptied.
    poolUsd: num(t?.total_reserve_in_usd),
    trades24h: trades,
    honeypot: goplus?.is_honeypot === "1" ? true : goplus?.is_honeypot === "0" ? false : null,
    sellTax: num(goplus?.sell_tax),
  };
}

export const usd = (n: number) => (n > 0 && n < 1 ? "under $1" : n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : `$${Math.floor(n).toLocaleString("en-US")}`);
export const percent = (n: number) => `${Math.round(n * 1000) / 10}%`;

export function statusOf(m: Market): { status: Status; why: string } {
  const { poolUsd, trades24h, honeypot, sellTax } = m;
  if (poolUsd !== null && poolUsd < DEAD_POOL_USD && trades24h === 0) return { status: "Dead", why: `Its pools hold ${usd(poolUsd)}, and nobody traded it in the last 24 hours.` };
  if (honeypot) return { status: "Dead", why: "It can't be sold, according to GoPlus's test." };
  if (poolUsd !== null && poolUsd < DYING_POOL_USD) return { status: "Dying", why: `Its pools hold only ${usd(poolUsd)}.` };
  if (sellTax !== null && sellTax >= DYING_SELL_TAX) return { status: "Dying", why: `Selling it costs ${percent(sellTax)} in tax.` };
  const missing = [poolUsd === null && "pool size", honeypot === null && "whether it can be sold", sellTax === null && "sell tax"].filter(Boolean);
  if (missing.length) return { status: "Not enough data", why: `We couldn't find out: ${missing.join(", ")}.` };
  return { status: "Alive", why: `Its pools hold ${usd(poolUsd!)}, and it can be sold. That says nothing about who is behind it.` };
}
