import { copycatSummary } from "@/lib/copycats";
import { todaysCheck } from "@/lib/check";
import { ReadingError } from "@/lib/today";

// Today's verdict + reading for a token, as JSON. Same numbers as the Reading page and the card image.
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  try {
    const c = await todaysCheck(token);
    const body = {
      token,
      symbol: c.metrics.symbol,
      date: c.date,
      fetchedAt: c.fetchedAt,
      stale: c.stale,
      verdict: c.risk.verdict,
      reading: { twi: c.reading.twi, english: c.reading.english, why: c.reading.why },
      metrics: c.metrics,
      flags: c.risk.flags,
      dumpRisk: c.risk.dumpRisk,
      safeSizeUsd: c.risk.safeSizeUsd,
      pulse: c.risk.pulse,
      trading: c.risk.trading,
      copycats: await copycatSummary(c.metrics.symbol, token),
      images: { card: `/api/preview/${token}` },
      attribution: "Data by Coingecko API",
    };
    return Response.json(body, { headers: { "cache-control": "public, s-maxage=60, stale-while-revalidate=60" } });
  } catch (e) {
    if (e instanceof ReadingError && e.problem === "bad_address") return Response.json({ error: "Not a Solana token address" }, { status: 400 });
    if (e instanceof ReadingError && e.problem === "no_data") return Response.json({ error: "No market data for this token" }, { status: 404 });
    console.error("reading failed", token, e);
    return Response.json({ error: "Market data unavailable" }, { status: 502 });
  }
}
