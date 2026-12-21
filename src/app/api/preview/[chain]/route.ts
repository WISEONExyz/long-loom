import { legacyChain, previewResponse } from "@/lib/routes";

// Old route: /api/preview/<token>, still used by shared links, Telegram replies and alerts sent before Base.
// The segment is the token (Next.js needs one name per dynamic level). Served directly, not redirected,
// so link-preview crawlers that don't follow redirects keep working.
export async function GET(_req: Request, { params }: RouteContext<"/api/preview/[chain]">) {
  const { chain: token } = await params;
  return previewResponse(token, legacyChain(token));
}
