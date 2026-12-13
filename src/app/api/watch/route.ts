import { ReadingError } from "@/lib/today";
import { addWatch, listWatches, removeWatch, setRules, watcherId, WatchError } from "@/lib/watch";

const fail = (e: unknown) => {
  if (e instanceof WatchError) return Response.json({ error: e.message }, { status: e.status });
  if (e instanceof ReadingError) return Response.json({ error: e.problem === "no_data" ? "CoinGecko has no data for this token, so there's nothing to watch." : "Couldn't read this token right now." }, { status: e.problem === "no_data" ? 404 : 502 });
  console.error("watch failed", e);
  return Response.json({ error: "Something went wrong. Please try again." }, { status: 500 });
};
const noStore = { headers: { "cache-control": "no-store" } };

// GET → { watches, telegram, pushDevices } for this browser's watcher (cookie)
export async function GET() {
  try {
    const id = await watcherId(false);
    return Response.json(id ? await listWatches(id) : { watches: [], telegram: false, pushDevices: 0 }, noStore);
  } catch (e) { return fail(e); }
}

// POST { token } → start watching (creates the watcher cookie on first use)
export async function POST(req: Request) {
  try {
    const { token } = (await req.json().catch(() => ({}))) as { token?: string };
    const id = (await watcherId(true))!;
    await addWatch(id, token?.trim() ?? "");
    return Response.json(await listWatches(id), noStore);
  } catch (e) { return fail(e); }
}

// PATCH { token, rules } → switch rules on/off
export async function PATCH(req: Request) {
  try {
    const { token, rules } = (await req.json().catch(() => ({}))) as { token?: string; rules?: unknown };
    const id = await watcherId(false);
    if (!id || !token) return Response.json({ error: "Nothing to change." }, { status: 400 });
    await setRules(id, token, rules);
    return Response.json(await listWatches(id), noStore);
  } catch (e) { return fail(e); }
}

// DELETE ?token= → stop watching
export async function DELETE(req: Request) {
  try {
    const token = new URL(req.url).searchParams.get("token") ?? "";
    const id = await watcherId(false);
    if (!id) return Response.json({ watches: [], telegram: false, pushDevices: 0 });
    await removeWatch(id, token);
    return Response.json(await listWatches(id), noStore);
  } catch (e) { return fail(e); }
}
