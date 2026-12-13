import { removePushSubscription, savePushSubscription, watcherId, WatchError } from "@/lib/watch";

// POST a PushSubscription (JSON) → saved for this browser's watcher. DELETE { endpoint } → removed.
export async function POST(req: Request) {
  try {
    const sub = await req.json().catch(() => ({}));
    const id = (await watcherId(true))!;
    await savePushSubscription(id, sub);
    return Response.json({ ok: true });
  } catch (e) {
    if (e instanceof WatchError) return Response.json({ error: e.message }, { status: e.status });
    console.error("push subscribe failed", e);
    return Response.json({ error: "Couldn't turn on browser alerts." }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const { endpoint } = (await req.json().catch(() => ({}))) as { endpoint?: string };
    const id = await watcherId(false);
    if (id && endpoint) await removePushSubscription(id, endpoint);
    return Response.json({ ok: true });
  } catch (e) {
    console.error("push unsubscribe failed", e);
    return Response.json({ error: "Couldn't turn off browser alerts." }, { status: 500 });
  }
}
