import { connection } from "next/server";
import { pngResponse, svgToPng } from "@/lib/png";
import { publicLinks } from "@/lib/zb/batchServer";
import { CLOTH_W, IRIS, KENTE, renderCloth } from "@/lib/zb/cloth";
import { ZEC_EDITION } from "@/lib/edition";
import { zbEnabled } from "@/lib/zb/enabled";
import { KNOWN_TOKENS, PUBLISHED_PAIRS } from "@/lib/zb/proven";

// GET → the cloth as a PNG. Dark threads: links published before us, and links on the BSC testnet record.
export async function GET() {
  if (!zbEnabled()) return new Response("Not found", { status: 404 });
  await connection(); // drawn when asked for, not at build time, so new links show up
  try {
    const published = [...PUBLISHED_PAIRS].map((p) => p.split(":") as [string, string]);
    const svg = renderCloth({
      tokens: KNOWN_TOKENS.map((t) => t.token),
      links: [...published, ...(await publicLinks())],
      credits: ["HeroWorld case first published by ISACA in 2022."],
    }, ZEC_EDITION ? IRIS : KENTE);
    return pngResponse(svgToPng(svg, CLOTH_W), 60);
  } catch (e) {
    // Never a cloth with links missing: it would show a proven token as unproven
    console.error("cloth failed", (e as Error).message.slice(0, 200));
    return new Response("The cloth isn't available right now", { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
