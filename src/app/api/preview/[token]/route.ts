import { pngResponse, svgToPng } from "@/lib/png";
import { ReadingError, todaysReading } from "@/lib/today";

// Today's card for any token, from live data (before sealing). Used by the reading page (/oracle/[token])
// and as its link-preview image. todaysReading() freezes the metrics like a seal does, so this card
// equals the cloth that would be sealed, and falls back to the latest stored snapshot if CoinGecko is down.
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  try {
    const { card } = await todaysReading(token);
    return pngResponse(svgToPng(card), 300);
  } catch (e) {
    if (e instanceof ReadingError && e.problem === "bad_address") return new Response("Not a Solana token address", { status: 400 });
    if (e instanceof ReadingError && e.problem === "no_data") return new Response("No market data for this token", { status: 404 });
    console.error("preview failed", token, e);
    return new Response("Market data unavailable", { status: 502 });
  }
}
