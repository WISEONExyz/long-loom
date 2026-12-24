// Which CoinGecko plan the server uses. CG_PLAN=pro (the default) or demo, the free plan:
// no top-holder list, holder history or token candles, and 10,000 calls a month (about 320 a day).
export function cgPlan() {
  const plan = (process.env.CG_PLAN ?? "").trim().toLowerCase() || "pro";
  if (plan === "pro") return { demo: false, base: "https://pro-api.coingecko.com/api/v3", header: "x-cg-pro-api-key", keyName: "CG_API_KEY" } as const;
  if (plan === "demo") return { demo: true, base: "https://api.coingecko.com/api/v3", header: "x-cg-demo-api-key", keyName: "CG_DEMO_API_KEY" } as const;
  throw new Error("CG_PLAN must be pro or demo");
}

/** Picks a limit or cache time by plan. */
export const byPlan = <T>(pro: T, demo: T): T => (cgPlan().demo ? demo : pro);
