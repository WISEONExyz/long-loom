import "server-only";
import { createRequire } from "node:module";
import path from "node:path";
import type * as ZcashUtils from "@ledgerhq/zcash-utils";
import { toDeposit, type Deposit } from "./tips";

// Reads deposits with the treasury's VIEWING key: it can see payments but can't spend. Decryption happens on this
// server; the outside node only sees which blocks and transactions are fetched. Never log the key.

const SERVER = () => process.env.ZB_LIGHTWALLETD_URL || "https://testnet.zec.rocks:443";

/** The treasury's public testnet address. It must belong to ZB_TREASURY_VIEWING_KEY, or deposits can't be seen. */
export const TREASURY = process.env.ZB_TREASURY_ADDRESS?.trim()
  || "utest1dl39t59kdvtg9k3vt9w8egaj69drpkj4pywptzkanutlslphgdw933pnehz69d87tssgvcga2f0jstgnlazkml2rjatlt2kjat5x83wg0rnzc5us0fm6eftq2tehkpnn8dpkgtac99xmtp442rw5u5896nnu0cz8z5lmne8xpss2wtd0";

function viewingKey(): string | null {
  const key = process.env.ZB_TREASURY_VIEWING_KEY?.trim();
  return key && /^uviewtest1[02-9ac-hj-np-z]+$/.test(key) ? key : null;
}
export const canSeeDeposits = () => viewingKey() !== null;

// A native module, which the bundler can't pack, so it's loaded from node_modules when first needed
let lib: typeof ZcashUtils | null = null;
const zcash = () => (lib ??= createRequire(path.join(process.cwd(), "package.json"))("@ledgerhq/zcash-utils") as typeof ZcashUtils);

export const zcashTip = () => zcash().getChainTip(SERVER());

/** Every payment to the treasury with a Dead Threads memo, from a block up to now. */
export async function readDeposits(fromBlock: number): Promise<Deposit[]> {
  const key = viewingKey();
  if (!key) throw new Error("ZB_TREASURY_VIEWING_KEY is not a testnet viewing key");
  const tip = await zcashTip();
  if (fromBlock > tip) return [];
  const stream = await zcash().startSync({ grpcUrl: SERVER(), viewingKey: key, startHeight: fromBlock, endHeight: tip, network: "testnet", orchardOnly: true });
  const found: Deposit[] = [];
  for (let tx = await stream.next(); tx; tx = await stream.next()) {
    for (const note of [...tx.orchardNotes, ...tx.ironwoodNotes]) {
      if (note.transferType !== "incoming") continue;
      const d = toDeposit({ txid: tx.txid, memo: note.memo, amountZat: Number(note.amount), block: tx.blockHeight, blockTimeS: tx.blockTime });
      if (d) found.push(d);
    }
  }
  return found;
}
