import { testAlert } from "@/lib/alerts";
import { watcherId } from "@/lib/watch";

const last = new Map<string, number>(); // per-instance throttle: one test a minute per watcher

// POST → sends a test alert to this watcher's browsers and Telegram
export async function POST() {
  const id = await watcherId(false);
  if (!id) return Response.json({ error: "Watch a token first." }, { status: 400 });
  if (Date.now() - (last.get(id) ?? 0) < 60_000) return Response.json({ error: "One test a minute." }, { status: 429 });
  last.set(id, Date.now());
  try {
    return Response.json(await testAlert(id));
  } catch (e) {
    console.error("test alert failed", e);
    return Response.json({ error: "Couldn't send a test alert." }, { status: 500 });
  }
}
