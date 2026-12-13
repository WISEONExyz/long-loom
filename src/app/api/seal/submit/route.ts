import { SealError, submitSeal } from "@/lib/seal";

// POST { claimId, signature } → today's seal state (sealed | in_progress) once the signature checks out.
export async function POST(req: Request) {
  let body: { claimId?: string; signature?: string };
  try { body = await req.json(); } catch { return Response.json({ error: "Send JSON" }, { status: 400 }); }
  if (!body.claimId || !body.signature) return Response.json({ error: "claimId and signature are required" }, { status: 400 });
  try {
    const state = await submitSeal(body.claimId, body.signature);
    const extra = state.state === "sealed" ? { receiptUrl: `/cloth/${state.asset}` } : {};
    return Response.json({ ...state, ...extra }, { status: state.state === "in_progress" ? 202 : 200 });
  } catch (e) {
    if (e instanceof SealError) return Response.json({ error: e.message }, { status: e.status });
    console.error("seal submit failed", e);
    return Response.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
