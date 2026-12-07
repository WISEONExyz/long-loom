// Offline check: recipe → on-chain attributes → recipe re-weaves the identical cloth.
import { weave } from "../src/lib/cloth";
import { freeze, fromAttributes, toAttributes } from "../src/lib/cloth/recipe";
const m = { address: "DKu9kykSfbN5LBfFXtNNDPaX35o4Fv6vJ9FKk7pZpump", symbol: "AVA", priceUsd: 0.007525, change24hPct: 4.5123, volume24hUsd: 10033413.4, liquidityUsd: 742029.9, holders: 47749, top10ExLpPct: 70.6577, lpPct: 6.238, devPct: null, holderTrend7dPct: 3.8011, topHolderShares: [17.4204, 14.2994, 12.0735] };
const r = freeze(m, "2026-12-07");
const attrs = toAttributes(r);
const back = fromAttributes(attrs);
const r2 = freeze(m, "2026-12-07", { fetchedAt: "2026-12-07T15:00:00.000Z", hash: "ab".repeat(32) });
const withProv = fromAttributes(toAttributes(r2));
const provOk = withProv.sourceHash === "ab".repeat(32) && weave(withProv.metrics, withProv.date).card === weave(r.metrics, r.date).card;
const same = provOk && weave(r.metrics, r.date).card === weave(back.metrics, back.date).card;
const bytes = attrs.reduce((s, a) => s + a.key.length + a.value.length + 8, 0);
console.log(same ? "✓ identical cloth after round-trip" : "✗ cloth differs", `| ${attrs.length} attributes, ~${bytes} bytes on-chain`);
if (!same) process.exit(1);
