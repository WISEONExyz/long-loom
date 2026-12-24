// CoinGecko plan checks, offline (fetch is replaced). Run: npm run test:plan
import assert from "node:assert/strict";
import { assess } from "../src/lib/risk";
import { weave } from "../src/lib/cloth";
import { toMetrics } from "../src/lib/cloth/metrics";
import { freeze, fromAttributes, toAttributes } from "../src/lib/cloth/recipe";
import { legendFor } from "../src/lib/legend";
import { duePick, evaluate, DEFAULT_RULES, nextState } from "../src/lib/watchRules";
import { fetchMarket, fetchRaw } from "../src/lib/coingecko";

const T = "DKu9kykSfbN5LBfFXtNNDPaX35o4Fv6vJ9FKk7pZpump", POOL = "J3k4T9XHhhAGrZ64ukcya19FApC8jf8xaTWwYJfjTR4p";
const calls: { url: string; headers: Record<string, string> }[] = [];
const PAID = /\/top_holders|\/holders_chart|\/tokens\/[^/]+\/ohlcv/;
const cachedAt = "Wed, 23 Dec 2026 10:00:00 GMT";
globalThis.fetch = (async (url: string, init: { headers: Record<string, string> }) => {
  calls.push({ url, headers: init.headers });
  const demo = url.startsWith("https://api.coingecko.com/");
  if (demo && PAID.test(url)) return new Response("{}", { status: 401 });
  const attributes =
    url.includes("/top_holders") ? { holders: [{ rank: 1, address: "LP", label: "LP", percentage: "20" }, { rank: 2, address: "W", label: null, percentage: "15", value: "500" }] }
    : url.includes("/holders_chart") ? { token_holders_list: [["2026-12-16", 100], ["2026-12-23", 110]] }
    : url.includes("/ohlcv") ? { ohlcv_list: [[2, 0, 0, 0, 110, 1], [1, 100, 0, 0, 100, 1]] }
    : url.endsWith("/info") ? { holders: { count: 5000, distribution_percentage: { top_10: "72.5" } }, developer_holding_percentage: "1", mint_authority: "no", freeze_authority: "no" }
    : url.includes("/trades") ? null
    : { symbol: "AVA", price_usd: "1", volume_usd: { h24: "1000" }, total_reserve_in_usd: "50000" };
  const data = url.includes("/pools?") ? [{ attributes: { address: "small", reserve_in_usd: "1" } }, { attributes: { address: POOL, reserve_in_usd: "9", pool_created_at: "2024-11-13T19:03:45Z" } }]
    : attributes ? { attributes } : [];
  return new Response(JSON.stringify({ data }), { status: 200, headers: { date: cachedAt } });
}) as unknown as typeof fetch;

async function main() {
  // --- Pro is the default, and asks for exactly what it did before
  process.env.CG_API_KEY = "pro-key"; process.env.CG_DEMO_API_KEY = "demo-key";
  delete process.env.CG_PLAN;
  const pro = await fetchRaw(T);
  const root = `/api/v3/onchain/networks/solana/tokens/${T}`;
  assert.deepEqual(calls.map((c) => new URL(c.url).pathname + new URL(c.url).search).sort(), [root, `${root}/info`, `${root}/top_holders?holders=10`, `${root}/holders_chart?days=7`, `${root}/ohlcv/hour?aggregate=1&limit=24`].sort());
  for (const c of calls) { assert.ok(c.url.startsWith("https://pro-api.coingecko.com/")); assert.equal(c.headers["x-cg-pro-api-key"], "pro-key"); assert.ok(!JSON.stringify(c).includes("demo-key")); }
  const proM = toMetrics(T, pro.raw);
  assert.deepEqual([proM.top10ExLpPct, proM.lpPct, proM.topHolderShares], [52.5, 20, [15]]);
  console.log("✓ pro: default, same five requests, same numbers");

  // --- Demo: own address, own header, own key, no paid endpoints
  calls.length = 0;
  process.env.CG_PLAN = "demo";
  const demo = await fetchRaw(T);
  await fetchMarket(T);
  for (const c of calls) { assert.ok(c.url.startsWith("https://api.coingecko.com/")); assert.equal(c.headers["x-cg-demo-api-key"], "demo-key"); assert.ok(!JSON.stringify(c).includes("pro-key")); assert.doesNotMatch(c.url, PAID); }
  assert.ok(new Set(calls.map((c) => c.url)).size <= 5, "a check costs at most 5 calls");
  assert.ok(calls.some((c) => c.url.includes(`/pools/${POOL}/ohlcv/`) && c.url.includes(`token=${T}`)), "candles of the deepest pool, priced in this token");
  assert.equal(demo.fetchedAt, new Date(cachedAt).toISOString(), "says when the data was really fetched, not when the cache was read");
  const m = toMetrics(T, demo.raw);
  assert.ok(Math.abs(m.change24hPct - 10) < 1e-9);
  assert.deepEqual([m.top10ExLpPct, m.lpPct, m.holderTrend7dPct, m.topHolderShares], [null, null, null, []]);
  delete process.env.CG_DEMO_API_KEY;
  await assert.rejects(fetchRaw(T), /CG_DEMO_API_KEY is not set/);
  process.env.CG_PLAN = "free";
  await assert.rejects(fetchRaw(T), /CG_PLAN must be/);
  console.log("✓ demo: right address, header and key; no paid endpoints; unknowns stay unknown");

  // --- Unknown is never shown as 0%, "widely held" or an all-clear, and 72.5% (may include the pool) never trips the 60% rule
  const now = new Date("2026-12-23T12:00:00Z");
  const authorities = { mint: "revoked", freeze: "revoked", source: "coingecko", permanentDelegate: false, transferFeePct: null } as const;
  const risk = assess({ metrics: m, holders: [], authorities, pool: { address: POOL, createdAt: "2024-11-13T19:03:45Z", reserveUsd: 50000 }, trades: null, now });
  for (const id of ["top10", "biggest_wallet", "holders_trend"]) assert.equal(risk.flags.find((f) => f.id === id)!.status, "unknown", id);
  assert.equal(risk.dumpRisk, null);
  assert.equal(risk.verdict.level, "Caution");
  assert.match(risk.verdict.headline, /can't see who holds it/);
  const { reading, spec } = weave(m, "2026-12-23");
  const words = JSON.stringify([reading, legendFor(m, spec)]);
  assert.doesNotMatch(words, /null|NaN|[Ww]idely held|hold 0/);
  assert.equal(spec.dominantStrip, null);
  console.log("✓ missing holders: not enough data, no all-clear");

  // --- Seals: unknown survives the chain round trip, and old receipts read back the same
  const attrs = toAttributes(freeze(m, "2026-12-23"));
  assert.equal(attrs.find((a) => a.key === "top10exLP")!.value, "");
  assert.deepEqual(toAttributes(fromAttributes(attrs)), attrs);
  assert.equal(fromAttributes(attrs).metrics.top10ExLpPct, null);
  const zero = toAttributes(freeze({ ...m, top10ExLpPct: 0, lpPct: 0 }, "2026-12-23"));
  assert.equal(fromAttributes(zero).metrics.top10ExLpPct, 0, "a sealed 0 stays 0");
  assert.deepEqual(weave(m, "2026-12-23").cloth, weave({ ...m, top10ExLpPct: 0 }, "2026-12-23").cloth, "same drawing as engine 1 gives");
  console.log("✓ seals and old receipts");

  // --- Alerts: losing the holder list must not look like the token changed
  const base = nextState(null, { symbol: "A", level: "High risk", headline: "h", top10: 70, sellPct: null, poolUsd: 100, holderTrend: 1 });
  const blind = nextState(base, { symbol: "A", level: "Lower risk", headline: "h", top10: null, sellPct: null, poolUsd: 100, holderTrend: null });
  const all = { ...DEFAULT_RULES, holders: true };
  assert.equal(evaluate(all, base, blind, {}, now).alerts.length, 0, "pro to demo");
  assert.equal(evaluate(all, blind, { ...base, top10: 90 }, {}, now).alerts.length, 0, "demo to pro");
  assert.equal(evaluate(all, blind, { ...blind, level: "Caution" }, {}, now).alerts.length, 1, "real changes still alert");

  // --- Watch job on demo: one token an hour, oldest first, failures don't block the queue
  const at = (min: number) => new Date(now.getTime() - min * 60_000).toISOString();
  const rows = (o: Record<string, number | null>) => Object.entries(o).map(([token, min]) => ({ token, checkedAt: min == null ? null : at(min) }));
  assert.deepEqual(duePick(rows({ a: 200, b: 300, c: 61 }), now), ["b"]);
  assert.deepEqual(duePick(rows({ a: 200, b: 30 }), now), [], "one was checked within the hour");
  assert.deepEqual(duePick(rows({ a: null, b: 90 }), now), ["a"], "never checked goes first");
  assert.deepEqual(duePick([], now), []);
  let day = rows({ a: 999, b: 999, c: 999 }), checks = 0;
  for (let i = 0; i < 96; i++) { const t = new Date(now.getTime() + i * 15 * 60_000), [x] = duePick(day, t); if (x) { checks++; day = day.map((r) => (r.token === x ? { ...r, checkedAt: t.toISOString() } : r)); } }
  assert.equal(checks, 24);
  console.log("✓ alerts and watch job: 24 checks a day at most");
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
