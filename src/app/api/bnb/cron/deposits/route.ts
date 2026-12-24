import { timingSafeEqual } from "node:crypto";
import { scanDeposits } from "@/lib/zb/tipServer";

// Finds deposits from people who closed the page after paying. Call it every hour or so:
//   GET /api/bnb/cron/deposits   with   Authorization: Bearer $ZB_WATCHER_SECRET
export async function GET(req: Request) {
  const secret = process.env.ZB_WATCHER_SECRET, got = Buffer.from(req.headers.get("authorization") ?? ""), want = Buffer.from(`Bearer ${secret}`);
  if (!secret || got.length !== want.length || !timingSafeEqual(got, want)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  try { return Response.json(await scanDeposits(true)); } catch (e) {
    console.error("deposit scan failed", (e as Error).message);
    return Response.json({ error: "Scan failed" }, { status: 500 });
  }
}
