import { weave } from "@/lib/cloth";
import { ENGINE_VERSION } from "@/lib/cloth/recipe";
import { siteUrl } from "@/lib/png";
import { readRecipe } from "@/lib/solana";

// NFT metadata JSON. Built from the recipe stored on-chain, so nothing here can drift from the chain.
export async function GET(_req: Request, { params }: { params: Promise<{ asset: string }> }) {
  const { asset } = await params;
  try {
    const { recipe } = await readRecipe(asset);
    if (recipe.engine !== ENGINE_VERSION) return Response.json({ error: `Unknown engine v${recipe.engine}` }, { status: 422 });
    const m = recipe.metrics;
    const { reading, spec } = weave(m, recipe.date);
    const image = `${siteUrl()}/api/cloth/${asset}`;
    return Response.json(
      {
        name: `${m.symbol} · ${reading.twi}`,
        symbol: "LOOM",
        description: `${reading.twi} — "${reading.english}". ${reading.why} Woven on ${recipe.date} from ${m.symbol} market data. Re-weave it from the on-chain recipe. Data by Coingecko API.`,
        image,
        external_url: `${siteUrl()}/oracle/${m.address}`,
        attributes: [
          { trait_type: "Proverb", value: reading.twi },
          { trait_type: "Mood", value: spec.mood },
          { trait_type: "Strips", value: spec.strips },
          { trait_type: "Edge", value: spec.edge },
          { trait_type: "Top 10 (ex-LP) %", value: m.top10ExLpPct ?? "Not known" },
          { trait_type: "Date", value: recipe.date },
        ],
        properties: { category: "image", files: [{ uri: image, type: "image/png" }] },
      },
      { headers: { "cache-control": "public, max-age=31536000, immutable" } },
    );
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 404 });
  }
}
