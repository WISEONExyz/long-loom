import { publicKey } from "@metaplex-foundation/umi";
import { SealError, seal, todaysSeal } from "@/lib/seal";

const isAddress = (s: string) => { try { publicKey(s); return true; } catch { return false; } };

// GET /api/mint?token=<mint> → today's seal state for a token: sealed | in_progress | open
export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get("token")?.trim() ?? "";
  if (!isAddress(token)) return Response.json({ error: "Not a valid Solana address" }, { status: 400 });
  try {
    return Response.json(await todaysSeal(token));
  } catch (e) {
    console.error(e);
    return Response.json({ error: "Couldn't check the seal right now." }, { status: 500 });
  }
}

// POST { token, owner? } → seals today's reading (or returns the existing seal). Never a dead end.
export async function POST(req: Request) {
  let body: { token?: string; owner?: string };
  try { body = await req.json(); } catch { return Response.json({ error: "Send JSON" }, { status: 400 }); }
  const token = body.token?.trim() ?? "";
  const owner = body.owner?.trim() || undefined;
  if (!isAddress(token) || (owner && !isAddress(owner))) return Response.json({ error: "Not a valid Solana address" }, { status: 400 });

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  try {
    const result = await seal(token, owner, ip);
    return Response.json(result, { status: result.state === "in_progress" ? 202 : 200 });
  } catch (e) {
    if (e instanceof SealError) return Response.json({ error: e.message }, { status: e.status });
    console.error(e);
    return Response.json({ error: "Something went wrong." }, { status: 500 });
  }
}
