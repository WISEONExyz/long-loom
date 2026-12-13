import { isSolanaAddress } from "@/lib/address";
import { addWitness, WitnessError, witnessesFor } from "@/lib/witness";

// GET /api/witness?asset= → { count, recent }
export async function GET(req: Request) {
  const asset = new URL(req.url).searchParams.get("asset")?.trim() ?? "";
  if (!isSolanaAddress(asset)) return Response.json({ error: "Not a valid Solana address" }, { status: 400 });
  try {
    return Response.json(await witnessesFor(asset));
  } catch (e) {
    console.error(e);
    return Response.json({ error: "Couldn't read witnesses right now." }, { status: 500 });
  }
}

// POST { asset, wallet, signature, nonce } — signature over "Long Loom witness\nasset: <asset>\nnonce: <nonce>"
export async function POST(req: Request) {
  let b: { asset?: string; wallet?: string; signature?: string; nonce?: string };
  try { b = await req.json(); } catch { return Response.json({ error: "Send JSON" }, { status: 400 }); }
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  try {
    return Response.json(await addWitness({ asset: b.asset ?? "", wallet: b.wallet ?? "", signature: b.signature ?? "", nonce: b.nonce ?? "" }, ip));
  } catch (e) {
    if (e instanceof WitnessError) return Response.json({ error: e.message }, { status: e.status });
    console.error("witness failed", e);
    return Response.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
