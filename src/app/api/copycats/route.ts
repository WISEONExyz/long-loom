import { cleanName, findCopycats } from "@/lib/copycats";

// GET /api/copycats?name=<name or symbol> → { query, real, others, fetchedAt, attribution }   (cached 10 min)
export async function GET(req: Request) {
  const name = cleanName(new URL(req.url).searchParams.get("name") ?? "");
  if (!name) return Response.json({ error: "Give a token name, e.g. ?name=AVA" }, { status: 400 });
  try {
    const r = await findCopycats(name);
    return Response.json({ ...r, attribution: "Data by Coingecko API" }, { headers: { "cache-control": "public, s-maxage=600, stale-while-revalidate=600" } });
  } catch (e) {
    console.error("copycats failed", e);
    return Response.json({ error: "Couldn't search right now." }, { status: 502 });
  }
}
