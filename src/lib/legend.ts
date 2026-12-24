import type { ClothSpec, TokenMetrics } from "./cloth/types";

// Maps each visual feature of the cloth to the number that produced it, in plain words.
// The thresholds here describe spec.ts: if spec.ts changes, change this too.

export interface LegendRow {
  /** what you see in the cloth */
  feature: string;
  /** what it looks like today */
  looks: string;
  /** the number behind it */
  because: string;
  /** the rule, in one line */
  rule: string;
}

const n = (x: number) => Math.round(x).toLocaleString("en");
const pct = (x: number) => `${x.toFixed(Math.abs(x) >= 10 ? 0 : 1)}%`;
const signed = (x: number) => `${x >= 0 ? "+" : "−"}${pct(Math.abs(x))}`;

export function legendFor(m: TokenMetrics, spec: ClothSpec): LegendRow[] {
  const turnover = m.liquidityUsd > 0 ? m.volume24hUsd / m.liquidityUsd : 0;
  const colours = { rising: "Gold and green", falling: "Red and black", calm: "Blue and white" }[spec.mood];
  const trend = m.holderTrend7dPct;

  return [
    {
      feature: "Strips",
      looks: `${spec.strips} strips sewn together`,
      because: `${n(m.holders)} holders`,
      rule: "More holders, wider cloth: 5 strips under 2,000 holders, 7 under 10,000, 9 under 50,000, 11 above.",
    },
    {
      feature: "Colour",
      looks: colours,
      because: `${signed(m.change24hPct)} price in 24 hours`,
      rule: "Up 3% or more: gold and green. Down 3% or more: red and black. In between: blue.",
    },
    {
      feature: "Busyness",
      looks: `${spec.blocksPerStrip} pattern blocks per strip`,
      because: `${turnover >= 10 ? n(turnover) : turnover.toFixed(1)}× its liquidity traded in 24 hours`,
      rule: "The more it trades for its size, the busier the weave (5 to 14 blocks).",
    },
    {
      feature: "Lopsided strip",
      looks:
        spec.dominantStrip != null ? "One strip is much wider than the rest"
        : (m.top10ExLpPct ?? 0) >= 30 ? "Strips are slightly uneven"
        : "Strips are even",
      because: m.top10ExLpPct == null ? "Not enough data on the top 10 wallets, so the strips are drawn even" : `Top 10 wallets hold ${pct(m.top10ExLpPct)}, not counting the liquidity pool`,
      rule: "Under 30%: even. 30–60%: uneven. Over 60%: one strip grows with the biggest wallet.",
    },
    {
      feature: "Edge",
      looks: spec.edge === "clean" ? "Clean, even fringe" : spec.edge === "frayed" ? "Frayed, gappy fringe" : "Plain fringe",
      because: trend == null ? "No holder history yet" : `Holders ${signed(trend)} over 7 days`,
      rule: "Holders up 5% or more this week: clean. Down 2% or more: frayed. Otherwise: plain.",
    },
    {
      feature: "Black thread",
      looks: spec.hiddenHand ? "A black thread runs down the cloth" : "No black thread",
      because: m.devPct == null ? "Developer's wallet not known" : `Developer holds ${pct(m.devPct)}`,
      rule: "A black thread appears when the developer holds more than 5%.",
    },
  ];
}
