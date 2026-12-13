import { isSolanaAddress } from "@/lib/address";
import { latestSeals, myReceipts } from "@/lib/receipts";

// GET /api/receipts?wallet=<address> → { sealed, witnessed, callers }   (no wallet → { latest })
export async function GET(req: Request) {
  const wallet = new URL(req.url).searchParams.get("wallet")?.trim() ?? "";
  try {
    if (!wallet) return Response.json({ latest: await latestSeals() });
    if (!isSolanaAddress(wallet)) return Response.json({ error: "Not a valid Solana address" }, { status: 400 });
    return Response.json(await myReceipts(wallet), { headers: { "cache-control": "no-store" } });
  } catch (e) {
    console.error("receipts failed", e);
    return Response.json({ error: "Couldn't load receipts right now." }, { status: 500 });
  }
}
