import { parseChain, readingResponse } from "@/lib/routes";

// Today's verdict + reading for a token on a chain, as JSON. Same numbers as the Reading page and the card image.
export async function GET(_req: Request, { params }: RouteContext<"/api/reading/[chain]/[token]">) {
  const { chain, token } = await params;
  const c = parseChain(chain);
  if (!c) return Response.json({ error: "Unknown chain. Use solana or base." }, { status: 404 });
  return readingResponse(token, c);
}
