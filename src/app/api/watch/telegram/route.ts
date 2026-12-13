import { telegramLink, watcherId, WatchError } from "@/lib/watch";

// POST → { url } a one-time t.me link that connects Telegram to this browser's watch list
export async function POST() {
  try {
    const id = (await watcherId(true))!;
    return Response.json({ url: await telegramLink(id) });
  } catch (e) {
    if (e instanceof WatchError) return Response.json({ error: e.message }, { status: e.status });
    console.error("telegram link failed", e);
    return Response.json({ error: "Couldn't make a Telegram link." }, { status: 500 });
  }
}
