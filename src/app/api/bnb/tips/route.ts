import { zbEnabled } from "@/lib/zb/enabled";
import { createClaim, TipError } from "@/lib/zb/tipServer";

// POST { tokenA, tokenB, hashes } → { code, to, amount, expiresAt, text }. Checks the proof before asking for a deposit.
export async function POST(req: Request) {
  if (!zbEnabled()) return Response.json({ error: "Not found" }, { status: 404 });
  const body = (await req.json().catch(() => null)) as { tokenA?: unknown; tokenB?: unknown; hashes?: unknown } | null;
  if (!body || typeof body !== "object") return Response.json({ error: "Send JSON" }, { status: 400 });
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  try {
    return Response.json(await createClaim({ tokenA: body.tokenA, tokenB: body.tokenB, hashes: body.hashes }, ip));
  } catch (e) {
    if (e instanceof TipError) return Response.json({ error: e.message }, { status: e.status });
    console.error("tip check failed", (e as Error).message); // never the request itself
    return Response.json({ error: "We couldn't check that just now. You haven't paid anything. Try again in a minute." }, { status: 503 });
  }
}
