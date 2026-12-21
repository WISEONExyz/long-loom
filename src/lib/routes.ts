import "server-only";
import { CHAIN, chainOfAddress, isChain, normalizeAddress, previewPath, type Chain } from "./chains";
import { todaysCheck } from "./check";
import { copycatSummary } from "./copycats";
import { pngResponse, svgToPng } from "./png";
import { ReadingError, todaysReading } from "./today";

// Shared by the canonical /api/…/[chain]/[token] routes and the old /api/…/[token] aliases.

/** Old routes carried only the token: its shape says the chain. Anything else is read as Solana, as before. */
export function legacyChain(token: string): Chain {
  return chainOfAddress(token) ?? "solana";
}

/** null when the chain segment isn't one we support. */
export function parseChain(s: string): Chain | null {
  return isChain(s) ? s : null;
}

export async function readingResponse(rawToken: string, chain: Chain): Promise<Response> {
  const token = normalizeAddress(chain, rawToken);
  try {
    const c = await todaysCheck(token, chain);
    const body = {
      chain,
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
      copycats: await copycatSummary(c.metrics.symbol, token, chain),
      images: { card: previewPath(chain, token) },
      attribution: "Data by Coingecko API",
    };
    return Response.json(body, { headers: { "cache-control": "public, s-maxage=60, stale-while-revalidate=60" } });
  } catch (e) {
    if (e instanceof ReadingError && e.problem === "bad_address") return Response.json({ error: `Not a ${CHAIN[chain].name} token address` }, { status: 400 });
    if (e instanceof ReadingError && e.problem === "no_data") return Response.json({ error: "No market data for this token" }, { status: 404 });
    console.error("reading failed", chain, token, e);
    return Response.json({ error: "Market data unavailable" }, { status: 502 });
  }
}

/**
 * Today's card for any token, from live data (before sealing). todaysReading() freezes the metrics like a seal does,
 * so this card equals the cloth that would be sealed, and falls back to the latest stored snapshot if CoinGecko is down.
 */
export async function previewResponse(rawToken: string, chain: Chain): Promise<Response> {
  const token = normalizeAddress(chain, rawToken);
  try {
    const { card } = await todaysReading(token, chain);
    return pngResponse(svgToPng(card), 300);
  } catch (e) {
    if (e instanceof ReadingError && e.problem === "bad_address") return new Response(`Not a ${CHAIN[chain].name} token address`, { status: 400 });
    if (e instanceof ReadingError && e.problem === "no_data") return new Response("No market data for this token", { status: 404 });
    console.error("preview failed", chain, token, e);
    return new Response("Market data unavailable", { status: 502 });
  }
}
