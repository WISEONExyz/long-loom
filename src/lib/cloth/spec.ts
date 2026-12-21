import seedrandom from "seedrandom";
import type { ClothSpec, Mood, TokenMetrics } from "./types";

// Traditional Kente colour meanings (Akan):
// gold = wealth/royalty, green = growth/harvest, red = struggle/sacrifice,
// black = maturity/spiritual energy, blue = peace/harmony, white = purity.
export const KENTE = {
  gold: "#E3A916",
  green: "#1D7A3E",
  red: "#B3261E",
  black: "#151312",
  blue: "#1E4A93",
  white: "#F2E9D6",
} as const;

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

export function moodOf(change24hPct: number): Mood {
  if (change24hPct >= 3) return "rising";
  if (change24hPct <= -3) return "falling";
  return "calm";
}

function paletteFor(mood: Mood) {
  switch (mood) {
    case "rising":
      return { primary: KENTE.gold, secondary: KENTE.green, accent: KENTE.black, ground: KENTE.gold };
    case "falling":
      return { primary: KENTE.red, secondary: KENTE.black, accent: KENTE.gold, ground: KENTE.red };
    default:
      return { primary: KENTE.blue, secondary: KENTE.white, accent: KENTE.gold, ground: KENTE.blue };
  }
}

/** More holders → more strips sewn together ("more hands, wider cloth"). */
export function stripsFor(holders: number): number {
  if (holders < 2_000) return 5;
  if (holders < 10_000) return 7;
  if (holders < 50_000) return 9;
  return 11;
}

/** Turnover (24h volume ÷ liquidity) → how busy the weave is. */
export function blocksFor(volume: number, liquidity: number): number {
  const turnover = liquidity > 0 ? volume / liquidity : 0;
  return Math.round(clamp(5 + 3.5 * Math.log10(1 + turnover), 5, 14));
}

export function buildSpec(m: TokenMetrics, dateKey: string): ClothSpec {
  // Solana keeps its original seed, so every Solana cloth (sealed or not) weaves exactly as before.
  const seed = m.chain ? `${m.chain}:${m.address}:${dateKey}` : `${m.address}:${dateKey}`;
  const rng = seedrandom(seed);
  const strips = stripsFor(m.holders);
  const mood = moodOf(m.change24hPct);

  // Concentration → symmetry. Balanced under 30%, slightly uneven 30–60%,
  // one oversized strip above 60% (whales make the cloth lopsided).
  const conc = m.top10ExLpPct;
  let stripWidths = Array.from({ length: strips }, () => 1);
  let dominantStrip: number | null = null;
  if (conc >= 30 && conc < 60) {
    const jitter = ((conc - 30) / 30) * 0.35;
    stripWidths = stripWidths.map(() => 1 + (rng() * 2 - 1) * jitter);
  } else if (conc >= 60) {
    dominantStrip = Math.floor(rng() * strips);
    const biggest = m.topHolderShares[0] ?? conc / 4;
    // The dominant strip grows with the single largest holder's share.
    stripWidths[dominantStrip] = 1 + clamp(biggest / 6, 1.2, 3.5);
  }

  const trend = m.holderTrend7dPct;
  const edge = trend == null ? "plain" : trend >= 5 ? "clean" : trend <= -2 ? "frayed" : "plain";

  return {
    strips,
    stripWidths,
    dominantStrip,
    palette: paletteFor(mood),
    mood,
    blocksPerStrip: blocksFor(m.volume24hUsd, m.liquidityUsd),
    edge,
    hiddenHand: (m.devPct ?? 0) > 5,
    seed,
  };
}
