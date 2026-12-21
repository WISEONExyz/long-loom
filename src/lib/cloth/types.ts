import type { Chain } from "../chains";

// Everything the cloth engine needs, already reduced from CoinGecko responses.
export interface TokenMetrics {
  /** absent = Solana. Only set for other chains, so Solana metrics, recipes and seeds stay exactly as before. */
  chain?: Exclude<Chain, "solana">;
  address: string;
  symbol: string;
  name?: string;
  priceUsd: number;
  /** % change over the last 24h (hourly candles; daily fallback for older tokens) */
  change24hPct: number;
  volume24hUsd: number;
  liquidityUsd: number;
  holders: number;
  /** % of supply held by the top 10 wallets, EXCLUDING liquidity pools (isPoolLabel: "LP" on Solana) */
  top10ExLpPct: number;
  /** % held by labelled LP wallets inside the top 10 */
  lpPct: number;
  /** developer holding %, null when CoinGecko doesn't know the developer */
  devPct: number | null;
  /** holder-count change over 7 days, %; null if no history */
  holderTrend7dPct: number | null;
  /** individual shares of the top non-LP holders, largest first */
  topHolderShares: number[];
}

export type Mood = "rising" | "falling" | "calm";

export interface Reading {
  /** Twi name of the pattern / proverb */
  twi: string;
  /** English meaning */
  english: string;
  /** one plain sentence saying which number produced this reading */
  why: string;
  /** one plain line about ownership (verdictFor), English only */
  verdict: string;
}

export interface ClothSpec {
  strips: number;
  stripWidths: number[]; // relative widths, sum normalised later
  dominantStrip: number | null;
  palette: { primary: string; secondary: string; accent: string; ground: string };
  mood: Mood;
  blocksPerStrip: number;
  edge: "clean" | "plain" | "frayed";
  hiddenHand: boolean;
  seed: string;
}
