import { weave } from "@/lib/cloth";
import { ENGINE_VERSION } from "@/lib/cloth/recipe";
import { pngResponse, svgToPng } from "@/lib/png";
import { readRecipe } from "@/lib/solana";

// The minted cloth image, re-woven from the on-chain recipe. The recipe is immutable, so cache forever.
export async function GET(_req: Request, { params }: { params: Promise<{ asset: string }> }) {
  const { asset } = await params;
  try {
    const { recipe } = await readRecipe(asset);
    if (recipe.engine !== ENGINE_VERSION) return new Response("Unknown engine", { status: 422 });
    const { card } = weave(recipe.metrics, recipe.date);
    return pngResponse(svgToPng(card), 31536000);
  } catch {
    return new Response("Cloth not found", { status: 404 });
  }
}
