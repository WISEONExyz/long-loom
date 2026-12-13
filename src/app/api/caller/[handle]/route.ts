import { callerRecord, cleanHandle } from "@/lib/caller";

// GET /api/caller/<handle> → { handle, calls, stats, fetchedAt, attribution }
export async function GET(_req: Request, { params }: RouteContext<"/api/caller/[handle]">) {
  const handle = cleanHandle((await params).handle);
  if (!handle) return Response.json({ error: "Not a valid handle" }, { status: 400 });
  try {
    const r = await callerRecord(handle);
    return Response.json({ ...r, note: "Caller and source added by the people who sealed these.", attribution: "Data by Coingecko API" },
      { headers: { "cache-control": "public, s-maxage=300, stale-while-revalidate=300" } });
  } catch (e) {
    console.error("caller failed", e);
    return Response.json({ error: "Couldn't load this record right now." }, { status: 502 });
  }
}
