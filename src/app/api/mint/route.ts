import { isSolanaAddress } from "@/lib/address";
import { todaysSeal } from "@/lib/seal";

// GET /api/mint?token=<mint> → today's seal state for a token: sealed | in_progress | open
// Sealing itself needs a wallet signature: POST /api/seal/prepare, then /api/seal/submit.
export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get("token")?.trim() ?? "";
  if (!isSolanaAddress(token)) return Response.json({ error: "Not a valid Solana address" }, { status: 400 });
  try {
    return Response.json(await todaysSeal(token));
  } catch (e) {
    console.error(e);
    return Response.json({ error: "Couldn't check the seal right now." }, { status: 500 });
  }
}
