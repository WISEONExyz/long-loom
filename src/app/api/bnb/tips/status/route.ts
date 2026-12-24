import { zbEnabled } from "@/lib/zb/enabled";
import { tipStatus } from "@/lib/zb/tipServer";

// POST { code } → { state, reason, expiresAt }. POST so the code stays out of URLs and request logs.
export async function POST(req: Request) {
  if (!zbEnabled()) return Response.json({ error: "Not found" }, { status: 404 });
  const { code } = ((await req.json().catch(() => null)) ?? {}) as { code?: unknown };
  if (typeof code !== "string" || !/^[0-9A-Z]{16}$/.test(code)) return Response.json({ error: "Bad claim code" }, { status: 400 });
  try {
    const view = await tipStatus(code);
    return view ? Response.json(view) : Response.json({ error: "We don't know that claim code" }, { status: 404 });
  } catch (e) {
    console.error("tip status failed", (e as Error).message);
    return Response.json({ error: "We couldn't look for your payment just now." }, { status: 503 });
  }
}
