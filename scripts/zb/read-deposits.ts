// Test 1A: reads deposits to the treasury with its VIEWING key only. It can see payments but can't spend.
// Put ZB_TREASURY_VIEWING_KEY=uviewtest1... in .env.local, then run:
//   npx tsx --env-file=.env.local scripts/zb/read-deposits.ts [startBlock]
// Decryption happens on this computer. The server only sees which blocks and transactions are fetched. The key is never printed.
import { getChainTip, startSync } from "@ledgerhq/zcash-utils";
import { DEPOSIT_TAZ, parseMemo } from "../../src/lib/zb/tipMemo";

const SERVER = process.env.ZB_LIGHTWALLETD_URL || "https://testnet.zec.rocks:443";
const FIRST_BLOCK = 4_777_500; // shortly before our first payment, 23 Dec 2026
const EXPECTED_ZAT = 1_000_000; // 0.01 TAZ

async function main() {
  const key = process.env.ZB_TREASURY_VIEWING_KEY?.trim() ?? "";
  if (!key) throw new Error("ZB_TREASURY_VIEWING_KEY is missing from .env.local");
  if (!/^uviewtest1[02-9ac-hj-np-z]+$/.test(key)) throw new Error("ZB_TREASURY_VIEWING_KEY must be a testnet viewing key (it starts with uviewtest1). Never put a seed phrase or private key there.");

  const started = Date.now();
  const tip = await getChainTip(SERVER);
  const start = Number(process.argv[2] ?? FIRST_BLOCK);
  if (!Number.isInteger(start) || start < 1 || start > tip) throw new Error(`Start block must be between 1 and ${tip}`);

  const stream = await startSync({ grpcUrl: SERVER, viewingKey: key, startHeight: start, endHeight: tip, network: "testnet", orchardOnly: true });
  let deposits = 0, matched = 0;
  for (let tx = await stream.next(); tx; tx = await stream.next()) {
    for (const note of [...tx.orchardNotes, ...tx.ironwoodNotes].filter((n) => n.transferType === "incoming")) {
      deposits++;
      const tip = parseMemo(note.memo);
      const ok = tip !== null && note.amount === EXPECTED_ZAT;
      if (ok) matched++;
      console.log([
        `\n${ok ? "MATCH" : "OTHER"}  ${(note.amount / 1e8).toFixed(8)} TAZ  (${note.pool})`,
        `  txid    ${tx.txid}`,
        `  block   ${tx.blockHeight}  ${new Date(tx.blockTime * 1000).toISOString()}  ${tip ? "" : "memo isn't a Dead Threads memo"}`,
        ...(tip ? [`  code    ${tip.code}`, `  refund  ${tip.refundAddress.slice(0, 16)}...${tip.refundAddress.slice(-8)}`] : []),
      ].join("\n"));
    }
  }
  const { blocksScanned } = await stream.stats();
  console.log(`\n${matched} deposit(s) of ${DEPOSIT_TAZ} TAZ with a valid memo, ${deposits} incoming in total.`);
  console.log(`Read ${blocksScanned} blocks (${start} to ${tip}) in ${((Date.now() - started) / 1000).toFixed(1)}s.`);
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; });
