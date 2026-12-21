import { legacyChain, readingResponse } from "@/lib/routes";

// Old route: /api/reading/<token>. The segment is the token (Next.js needs one name per dynamic level);
// the address's shape says the chain. Canonical: /api/reading/<chain>/<token>.
export async function GET(_req: Request, { params }: RouteContext<"/api/reading/[chain]">) {
  const { chain: token } = await params;
  return readingResponse(token, legacyChain(token));
}
