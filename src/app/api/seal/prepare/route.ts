import { prepareSeal, SealError } from "@/lib/seal";
import { ReadingError } from "@/lib/today";

// POST { token, sealer, caller?, callerLink? } → { claimId, message } | { alreadySealed } | { inProgress }
export async function POST(req: Request) {
  let body: { token?: string; sealer?: string; caller?: string; callerLink?: string };
  try { body = await req.json(); } catch { return Response.json({ error: "Send JSON" }, { status: 400 }); }
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  try {
    const result = await prepareSeal(
      { token: body.token?.trim() ?? "", sealer: body.sealer?.trim() ?? "", caller: body.caller, callerLink: body.callerLink },
      ip,
    );
    return Response.json(result);
  } catch (e) {
    if (e instanceof SealError) return Response.json({ error: e.message }, { status: e.status });
    if (e instanceof ReadingError) return Response.json({ error: "No market data for this token right now." }, { status: 404 });
    console.error("seal prepare failed", e);
    return Response.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
