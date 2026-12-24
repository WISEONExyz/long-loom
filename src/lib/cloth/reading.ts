import type { Reading, TokenMetrics } from "./types";

// Hand-written readings. Never generate Twi with AI.
// VERIFY every entry with a Twi speaker before launch (spelling + meaning).
// Kente pattern names: Obaakofo Mmu Man, Emaa Da, Sika Futuro.
// Adinkra symbols (also Akan): Sankofa, Nkyinkyim, Nkonsonkonson, Ese Ne Tekrema.
const R = {
  obaakofo: { twi: "Obaakofo Mmu Man", english: "One person does not rule a nation" },
  emaaDa: { twi: "Emaa Da", english: "It has never happened before" },
  sikaFuturo: { twi: "Sika Futuro", english: "Gold dust" },
  sankofa: { twi: "Sankofa", english: "Go back and fetch what was left behind" },
  nkyinkyim: { twi: "Nkyinkyim", english: "The road of life is twisted" },
  nkonsonkonson: { twi: "Nkonsonkonson", english: "Linked like a chain, we stand together" },
  eseNeTekrema: { twi: "Ese Ne Tekrema", english: "The teeth and the tongue must live together" },
} as const;

const pct = (n: number) => `${n.toFixed(n >= 10 ? 0 : 1)}%`;

/**
 * One plain line about ownership, from the same numbers as the cloth. English only, no Twi.
 * Thresholds match spec.ts: 60% → one oversized strip, 30% → uneven strips, dev > 5% → black thread,
 * holders −2% in 7 days → frayed edge.
 */
export function verdictFor(m: TokenMetrics): string {
  const trend = m.holderTrend7dPct;
  const top10 = m.top10ExLpPct;
  if (top10 != null && top10 >= 60) return "Concentrated ownership. Be careful.";
  if ((m.devPct ?? 0) > 5) return "The developer still holds a large share. Be careful.";
  if (top10 == null) return "Not enough data on who holds it.";
  if (top10 >= 30) return "Fairly concentrated. Watch the biggest wallets.";
  if (trend != null && trend <= -2) return "Widely held, but holders are leaving.";
  if (trend != null && trend > 0) return "Widely held and growing.";
  return "Widely held.";
}

/** First matching rule wins. Concentration is checked first: it's the most important warning. */
export function readToken(m: TokenMetrics): Reading {
  return { ...proverbFor(m), verdict: verdictFor(m) };
}

function proverbFor(m: TokenMetrics): Omit<Reading, "verdict"> {
  const turnover = m.liquidityUsd > 0 ? m.volume24hUsd / m.liquidityUsd : 0;
  const top10 = m.top10ExLpPct;

  if (top10 != null && top10 >= 60)
    return { ...R.obaakofo, why: `The top 10 wallets hold ${pct(top10)} of ${m.symbol}, not counting the liquidity pool.` };

  if ((m.devPct ?? 0) > 5)
    return { ...R.sankofa, why: `The developer still holds ${pct(m.devPct!)} of ${m.symbol}. Look back before you step in.` };

  if (m.change24hPct >= 50)
    return { ...R.emaaDa, why: `${m.symbol} moved ${pct(m.change24hPct)} in 24 hours.` };

  if (m.change24hPct >= 3)
    return { ...R.sikaFuturo, why: `${m.symbol} is up ${pct(m.change24hPct)} today across ${m.holders.toLocaleString("en")} holders.` };

  if (m.change24hPct <= -10)
    return { ...R.sankofa, why: `${m.symbol} fell ${pct(Math.abs(m.change24hPct))} in 24 hours.` };

  if (turnover >= 30)
    return { ...R.nkyinkyim, why: `${m.symbol} traded ${Math.round(turnover)}× its liquidity in a day.` };

  if (top10 != null && top10 < 30 && (m.holderTrend7dPct ?? 0) > 0)
    return { ...R.nkonsonkonson, why: `No small group controls ${m.symbol}: the top 10 hold ${pct(top10)}, and holders grew ${pct(m.holderTrend7dPct!)} this week.` };

  return { ...R.eseNeTekrema, why: `${m.symbol} is quiet: ${m.holders.toLocaleString("en")} holders${top10 == null ? "" : `, top 10 hold ${pct(top10)}`}.` };
}

/** Every hand-written reading, for display (the home page marquee). */
export const PROVERBS = Object.values(R);
