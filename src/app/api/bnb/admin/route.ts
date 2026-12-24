import { adminView, isAdmin, markPaid, undoPaid } from "@/lib/zb/adminServer";
import { runBatch } from "@/lib/zb/batchServer";

export const maxDuration = 60;

// POST { action: "list" | "batch" | "paid" | "undo", txid?, payoutTxid? }   with   Authorization: Bearer $ZB_ADMIN_SECRET
export async function POST(req: Request) {
  const noStore = { headers: { "Cache-Control": "no-store" } };
  if (!isAdmin(req.headers.get("authorization"))) return Response.json({ error: "Wrong password." }, { status: 401, ...noStore });
  const b = ((await req.json().catch(() => null)) ?? {}) as { action?: unknown; txid?: unknown; payoutTxid?: unknown };
  try {
    let batch = null, problem: string | null = null;
    if (b.action === "batch") batch = await runBatch("demo");
    else if (b.action === "paid") problem = await markPaid(b.txid, b.payoutTxid);
    else if (b.action === "undo") problem = await undoPaid(b.txid);
    else if (b.action !== "list") return Response.json({ error: "Unknown action." }, { status: 400, ...noStore });
    if (problem) return Response.json({ error: problem }, { status: 422, ...noStore });
    return Response.json({ view: await adminView(), batch }, noStore);
  } catch (e) {
    console.error("admin action failed", ((e as { shortMessage?: string }).shortMessage ?? (e as Error).message).slice(0, 300));
    return Response.json({ error: "That didn't work. The server log says why." }, { status: 500, ...noStore });
  }
}
