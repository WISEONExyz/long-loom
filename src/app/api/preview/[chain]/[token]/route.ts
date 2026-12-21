import { parseChain, previewResponse } from "@/lib/routes";

// Today's card for a token on a chain: the Reading page's image and its link preview.
export async function GET(_req: Request, { params }: RouteContext<"/api/preview/[chain]/[token]">) {
  const { chain, token } = await params;
  const c = parseChain(chain);
  if (!c) return new Response("Unknown chain", { status: 404 });
  return previewResponse(token, c);
}
