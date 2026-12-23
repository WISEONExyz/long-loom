// Saves the chain data behind trails.json, so the tests run offline. Run: npx tsx scripts/zb/snapshot-trails.ts
import { writeFileSync } from "node:fs";
import trails from "../../src/lib/zb/fixtures/trails.json";
import { fetchPool, fetchTx } from "../../src/lib/zb/bsc";

const text = JSON.stringify(trails);
const hashes = [...new Set(text.match(/0x[0-9a-fA-F]{64}(?![0-9a-fA-F])/g))];
async function main() {
  const txs = await Promise.all(hashes.map(async (h) => { const tx = await fetchTx(h); if (!tx) throw new Error(`Not found: ${h}`); return tx; }));
  const pools = await Promise.all(trails.cases.flatMap((c) => (c.poolAdd ? [fetchPool(c.token, c.poolAdd).then((p) => { if (!p) throw new Error(`Pool not read: ${c.id}`); return [c.id, p] as const; })] : [])));
  const out = { takenAt: new Date().toISOString(), txs, pools: Object.fromEntries(pools) };
  writeFileSync("src/lib/zb/fixtures/chain.json", JSON.stringify(out, (_k, v) => (typeof v === "bigint" ? v.toString() : v), 1) + "\n");
  for (const [id, p] of pools) console.log(id, p.coin, "put", Number(p.put) / 1e18, "left", Number(p.left) / 1e18);
  console.log(`${txs.length} transactions saved`);
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
