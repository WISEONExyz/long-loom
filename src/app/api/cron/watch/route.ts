import { timingSafeEqual } from "node:crypto";
import { runWatchCron } from "@/lib/alerts";

// Called every 15 minutes by an external scheduler (cron-job.org or Supabase pg_cron + pg_net):
//   GET /api/cron/watch   with   Authorization: Bearer $CRON_SECRET
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const got = req.headers.get("authorization") ?? "";
  const want = `Bearer ${secret}`;
  if (!secret || got.length !== want.length || !timingSafeEqual(Buffer.from(got), Buffer.from(want)))
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  try {
    return Response.json(await runWatchCron());
  } catch (e) {
    console.error("watch cron failed", e);
    return Response.json({ error: "Cron failed" }, { status: 500 });
  }
}
