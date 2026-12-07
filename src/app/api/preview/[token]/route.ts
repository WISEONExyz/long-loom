import { weave } from "@/lib/cloth";
import { toMetrics } from "@/lib/cloth/metrics";
import { freeze, utcDay } from "@/lib/cloth/recipe";
import { getTokenMetrics, SOLANA_ADDRESS, type RawBundle } from "@/lib/coingecko";
import { pngResponse, svgToPng } from "@/lib/png";
import { db } from "@/lib/supabase";

// Today's cloth for any token, from live data (before sealing). Used by the reading page (/oracle/[token]) and link previews.
// If CoinGecko is unavailable (rate limit, or the free key expiring after 31 Dec), falls back to the
// latest stored snapshot so the demo keeps working. Sealed cloths never need CoinGecko: they re-weave from chain.
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!SOLANA_ADDRESS.test(token)) return new Response("Not a Solana token address", { status: 400 });
  const date = utcDay();
  try {
    const { metrics, source } = await getTokenMetrics(token);
    const recipe = freeze(metrics, date, source); // same rounding as a seal → preview matches the NFT
    return pngResponse(svgToPng(weave(recipe.metrics, date).card), 300);
  } catch (e) {
    try {
      const { data } = await db().from("snapshots").select("raw").eq("token", token).order("fetched_at", { ascending: false }).limit(1).maybeSingle();
      if (data?.raw) {
        const recipe = freeze(toMetrics(token, data.raw as RawBundle), date);
        return pngResponse(svgToPng(weave(recipe.metrics, date).card), 300);
      }
    } catch { /* fall through */ }
    return new Response((e as Error).message, { status: 502 });
  }
}
