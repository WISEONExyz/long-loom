// End-to-end devnet check, no Supabase or UI needed:
// mints a cloth with its recipe on-chain, reads the recipe back from Solana,
// re-weaves it, and confirms the re-woven cloth is identical to what was minted.
//
// Needs SPONSOR_SECRET_KEY (funded devnet wallet) in .env.local. CG_API_KEY optional:
// with it, a live token is used; without it, the AVA sample from the probe.
// Run: npx tsx --conditions=react-server --env-file=.env.local scripts/test-mint.ts [tokenAddress]
import { weave } from "../src/lib/cloth";
import { freeze, utcDay } from "../src/lib/cloth/recipe";
import { cluster, explorerUrl, mintCloth, readRecipe, umi } from "../src/lib/solana";
import type { TokenMetrics } from "../src/lib/cloth/types";

const sample: TokenMetrics = {
  address: "DKu9kykSfbN5LBfFXtNNDPaX35o4Fv6vJ9FKk7pZpump", symbol: "AVA", priceUsd: 0.007525,
  change24hPct: 4.5, volume24hUsd: 10033413, liquidityUsd: 742029, holders: 47749,
  top10ExLpPct: 70.66, lpPct: 6.24, devPct: 0, holderTrend7dPct: 3.8,
  topHolderShares: [17.42, 14.3, 12.07, 10.98, 8.01, 2.8, 2.42, 1.5, 1.13],
};

async function main() {
  const date = utcDay();
  const token = process.argv[2];
  let metrics = sample;
  let source: { fetchedAt: string; hash: string } | undefined;
  if (token && process.env.CG_API_KEY) {
    const { getTokenMetrics } = await import("../src/lib/coingecko");
    ({ metrics, source } = await getTokenMetrics(token));
  }
  const u = umi();
  const bal = await u.rpc.getBalance(u.identity.publicKey);
  console.log(`Cluster: ${cluster()}  Sponsor: ${u.identity.publicKey}  Balance: ${Number(bal.basisPoints) / 1e9} SOL`);

  const recipe = freeze(metrics, date, source);
  const before = weave(recipe.metrics, date);
  console.log(`Minting ${recipe.metrics.symbol} · ${before.reading.twi} ...`);
  const { asset, signature } = await mintCloth(recipe, {
    name: `${recipe.metrics.symbol} · ${before.reading.twi}`,
    siteUrl: process.env.SITE_URL ?? "http://localhost:3000",
  });
  console.log(`Asset: ${explorerUrl(asset)}\nTx:    ${explorerUrl(signature, "tx")}`);

  const back = await readRecipe(asset);
  const after = weave(back.recipe.metrics, back.recipe.date);
  console.log(after.card === before.card ? "✓ Re-woven from chain: identical cloth" : "✗ Re-woven cloth differs!");
  console.log(back.recipe.sourceHash ? `✓ Provenance on-chain: fetched ${back.recipe.fetchedAt}, source ${back.recipe.sourceHash.slice(0, 12)}…` : "(sample data: no provenance)");
  const after2 = await u.rpc.getBalance(u.identity.publicKey);
  console.log(`Cost of this seal: ${(Number(bal.basisPoints) - Number(after2.basisPoints)) / 1e9} SOL`);
  if (after.card !== before.card) process.exit(1);
}
main().catch((e) => { console.error(e); process.exit(1); });
