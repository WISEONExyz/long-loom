// Renders sample cards from the 7 Dec probe data so we can see the cloth before wiring the UI.
// Holder, volume and liquidity numbers are real (probe). 24h change and 7d holder trend
// were not captured by the probe, so the values marked ILLUSTRATIVE are made up for the preview.
// Run: npx tsx scripts/render-samples.ts
import { mkdirSync, writeFileSync } from "node:fs";
import { Resvg } from "@resvg/resvg-js";
import { weave } from "../src/lib/cloth";
import { toMetrics } from "../src/lib/cloth/metrics";
import type { TokenMetrics } from "../src/lib/cloth/types";

const AVA_TOP = [
  [null, "17.4204"], [null, "14.2994"], [null, "12.0735"], [null, "10.977"], [null, "8.0065"],
  ["LP", "6.238"], [null, "2.803"], [null, "2.4205"], [null, "1.5012"], [null, "1.1341"],
] as const;

const ava = toMetrics("DKu9kykSfbN5LBfFXtNNDPaX35o4Fv6vJ9FKk7pZpump", {
  token: { data: { attributes: { symbol: "AVA", price_usd: "0.007525", volume_usd: { h24: "10033413" }, total_reserve_in_usd: "742029" } } },
  info: { data: { attributes: { holders: { count: 47749, distribution_percentage: { top_10: "76.9" } }, developer_holding_percentage: "0.0" } } },
  top: { data: { attributes: { holders: AVA_TOP.map(([label, percentage], i) => ({ rank: i + 1, label, percentage })) } } },
  chart: { data: { attributes: { token_holders_list: [["2026-12-01", 46000], ["2026-12-07", 47749]] } } }, // ILLUSTRATIVE
  hourly: { data: { attributes: { ohlcv_list: [[2, 0, 0, 0, 0.007525, 0], [1, 0.0072, 0, 0, 0, 0]] } } }, // ILLUSTRATIVE (+4.5%)
});

const base = { priceUsd: 0, lpPct: 0, topHolderShares: [] as number[] };
const samples: TokenMetrics[] = [
  ava,
  { ...base, address: "2V1VcRwbu9qpdfApnZ8iMwX8dTjZJK8eRy55jR5Upump", symbol: "Blip", volume24hUsd: 3420559, liquidityUsd: 40944, holders: 4536, top10ExLpPct: 24.2, devPct: 0, change24hPct: 1.2, holderTrend7dPct: 12 },
  { ...base, address: "6XEE4YaxNArfMdh9KMqen9UgpwuMSCydY2mB5o31pump", symbol: "QBTC", volume24hUsd: 405486, liquidityUsd: 12616, holders: 1764, top10ExLpPct: 28.6, devPct: 0.1, change24hPct: -14, holderTrend7dPct: -6 },
  { ...base, address: "8TiMkgvsrat9tM2esko8zVTt99LZLpefUM4SnZaziXaQ", symbol: "QI", volume24hUsd: 546046, liquidityUsd: 59638, holders: 10188, top10ExLpPct: 44, devPct: 7, change24hPct: 6, holderTrend7dPct: 2, topHolderShares: [12, 8, 6] },
];

mkdirSync("samples", { recursive: true });
for (const m of samples) {
  const { card, reading, spec } = weave(m, "2026-12-07");
  writeFileSync(`samples/${m.symbol}.svg`, card);
  const png = new Resvg(card, { fitTo: { mode: "width", value: 600 } }).render().asPng();
  writeFileSync(`samples/${m.symbol}.png`, png);
  console.log(`${m.symbol.padEnd(5)} strips=${spec.strips} blocks=${spec.blocksPerStrip} mood=${spec.mood} edge=${spec.edge} dominant=${spec.dominantStrip} hand=${spec.hiddenHand} top10exLP=${m.top10ExLpPct?.toFixed(1)} → ${reading.twi}`);
}
