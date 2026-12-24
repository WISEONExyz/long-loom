import { timingSafeEqual } from "node:crypto";
import { scanDeposits } from "@/lib/zb/tipServer";
import { runBatch } from "@/lib/zb/batchServer";

export const maxDuration = 60;

// Publishes queued tips to BSC testnet. Call it every hour, on the hour; it only publishes at batch time.
//   GET /api/bnb/cron/batch   with   Authorization: Bearer $ZB_WATCHER_SECRET
export async function GET(req: Request) {
  const secret = process.env.ZB_WATCHER_SECRET, got = Buffer.from(req.headers.get("authorization") ?? ""), want = Buffer.from(`Bearer ${secret}`);
  if (!secret || got.length !== want.length || !timingSafeEqual(got, want)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  // Deposits first, so payments from closed pages are found too. If that fails, tips already queued still go out.
  const deposits = await scanDeposits(true).catch((e) => { console.error("deposit scan failed", (e as Error).message); return null; });
  try { return Response.json({ deposits, batch: await runBatch("scheduled") }, { status: deposits ? 200 : 500 }); } catch (e) {
    console.error("batch failed", ((e as { shortMessage?: string }).shortMessage ?? (e as Error).message).slice(0, 300));
    return Response.json({ error: "Batch failed" }, { status: 500 });
  }
}
