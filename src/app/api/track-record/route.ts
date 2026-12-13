import { trackRecord } from "@/lib/trackRecord";

// GET /api/track-record → { levels: [{ level, count, enough, medianPriceChangePct, poolGonePct, holdersFallingPct, basis }], ... }
export async function GET() {
  try {
    return Response.json({ ...(await trackRecord()), attribution: "Data by Coingecko API" },
      { headers: { "cache-control": "public, s-maxage=3600, stale-while-revalidate=3600" } });
  } catch (e) {
    console.error("track record failed", e);
    return Response.json({ error: "Couldn't build the track record right now." }, { status: 502 });
  }
}
