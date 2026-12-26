// Reads BNB Chain MAINNET over free public nodes. Read only: nothing here can send a transaction.
// The rules live in trail.ts, which never touches the network.
import type { BnbTx, Pool } from "./trail";

// The free nodes that returned all 21 test transactions, 2022 ones included (docs/zb-test.md)
const NODES = [
  "https://bsc-dataseed.bnbchain.org",
  "https://bsc-mainnet.public.blastapi.io",
  "https://bsc-dataseed1.defibit.io",
  "https://bsc-dataseed1.ninicoin.io",
];

const TRANSFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const MINT_V2 = "0x4c209b5fc8ad50758f13e2e1088ba56a560dff690a1c6fef26394f4c03821c4f";
// Base coins a pool can hold against the token. Stablecoins here have 18 decimals on BNB Chain.
const BASE_COINS: Record<string, Pool["coin"]> = {
  "0xbb4cdb9cbd36b01bd1cbaebf2de08d9173bc095c": "BNB",
  "0x55d398326f99059ff775485246999027b3197955": "USDT",
};
// PancakeSwap Infinity (concentrated liquidity) pool manager
const INFINITY_CL = "0xa0ffb9c1ce1fe56963b0321b32e7a0302114058b";
const MODIFY_LIQUIDITY = "0xf208f491";

type RawTx = { hash: string; from: string; to: string | null; value: string; input: string; blockNumber: string | null; transactionIndex: string | null };
type RawLog = { address: string; topics: string[]; data: string };
type RawReceipt = { status: string; contractAddress: string | null; logs: RawLog[] };

/** Asks each node in turn. `null` means every node that answered said "not found". Throws if none answered. */
async function rpc<T>(method: string, params: unknown[]): Promise<T | null> {
  let answered = false, last = "";
  for (const node of NODES) {
    try {
      const res = await fetch(node, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        signal: AbortSignal.timeout(8_000),
      });
      const body = (await res.json()) as { result?: T | null; error?: { message: string } };
      if (body.error) { last = body.error.message; continue; }
      answered = true;
      if (body.result != null) return body.result;
    } catch (e) { last = e instanceof Error ? e.message : String(e); }
  }
  if (!answered) throw new Error(`No BNB node answered ${method}: ${last}`);
  return null;
}

/** A confirmed transaction, or null when no node has it. */
export async function fetchTx(hash: string): Promise<BnbTx | null> {
  if (!/^0x[0-9a-f]{64}$/i.test(hash)) return null;
  const [tx, receipt] = await Promise.all([
    rpc<RawTx>("eth_getTransactionByHash", [hash]),
    rpc<RawReceipt>("eth_getTransactionReceipt", [hash]),
  ]);
  if (!tx || !receipt || tx.blockNumber === null || tx.transactionIndex === null) return null;
  return {
    hash: tx.hash.toLowerCase(),
    from: tx.from.toLowerCase(),
    to: tx.to?.toLowerCase() ?? null,
    wei: BigInt(tx.value),
    plain: tx.input === "0x",
    ok: receipt.status === "0x1",
    block: Number(tx.blockNumber),
    index: Number(tx.transactionIndex),
    created: receipt.contractAddress?.toLowerCase() ?? null,
  };
}

const wordOf = (address: string) => address.slice(2).toLowerCase().padStart(64, "0");
const call = (to: string, data: string) => rpc<string>("eth_call", [{ to, data }, "latest"]);

/**
 * The pool opened by a "pool add" transaction: when, what base coin went in, and what is left there now.
 * Knows PancakeSwap V2 pairs and full-range Infinity pools. Anything else is null: unknown, never "empty".
 */
export async function fetchPool(token: string, addHash: string): Promise<Pool | null> {
  const [tx, receipt] = await Promise.all([fetchTx(addHash), rpc<RawReceipt>("eth_getTransactionReceipt", [addHash])]);
  if (!tx?.ok || !receipt) return null;
  const at = { block: tx.block, index: tx.index };
  const t = token.toLowerCase();
  const touchesToken = receipt.logs.some((l) => l.address.toLowerCase() === t && l.topics[0] === TRANSFER);
  if (!touchesToken) return null;

  const pair = receipt.logs.find((l) => l.topics[0] === MINT_V2)?.address.toLowerCase();
  if (pair) {
    const paid = receipt.logs.find((l) => l.topics[0] === TRANSFER && l.topics.length === 3 && l.address.toLowerCase() in BASE_COINS && l.topics[2].slice(26).toLowerCase() === pair.slice(2));
    if (!paid) return null;
    const left = await call(paid.address, `0x70a08231${wordOf(pair)}`);
    if (!left) return null;
    return { token: t, openedBy: tx.from, at, coin: BASE_COINS[paid.address.toLowerCase()], put: BigInt(paid.data), left: BigInt(left) };
  }

  const change = receipt.logs.find((l) => l.address.toLowerCase() === INFINITY_CL && l.topics[0].startsWith(MODIFY_LIQUIDITY));
  if (change && tx.wei > BigInt(0)) {
    const id = change.topics[1].slice(2);
    const [liquidity, slot0] = await Promise.all([call(INFINITY_CL, `0xfa6793d5${id}`), call(INFINITY_CL, `0xc815641c${id}`)]);
    if (!liquidity || !slot0) return null;
    // BNB is always the first coin of the two, so its share of a full-range pool is liquidity / sqrt(price)
    const sqrtPrice = BigInt(slot0.slice(0, 66));
    if (sqrtPrice === BigInt(0)) return null;
    return { token: t, openedBy: tx.from, at, coin: "BNB", put: tx.wei, left: (BigInt(liquidity) << BigInt(96)) / sqrtPrice };
  }
  return null;
}

/** What a V2 pair holds of USDT right now. */
export async function fetchUsdtIn(pair: string): Promise<bigint> {
  const left = await call("0x55d398326f99059ff775485246999027b3197955", `0x70a08231${wordOf(pair)}`);
  if (!left || left === "0x") throw new Error("Couldn't read the pool");
  return BigInt(left);
}

/**
 * The free nodes that still answer questions about old blocks. Each one gave the right answer on both sides of all
 * five known launches (26 Dec 2026). They go quiet at times, so there's more than one.
 */
const ARCHIVES = ["https://bsc-mainnet.public.blastapi.io", "https://bsc.api.pocket.network", "https://56.rpc.thirdweb.com"];

async function hasCode(address: string, block: number): Promise<boolean> {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(ARCHIVES[attempt % ARCHIVES.length], {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_getCode", params: [address, `0x${block.toString(16)}`] }),
        signal: AbortSignal.timeout(6_000),
      });
      const body = (await res.json()) as { result?: string };
      if (typeof body.result !== "string") throw new Error("No answer about an old block");
      return body.result.length > 2;
    } catch (e) {
      if (attempt === ARCHIVES.length * 2 - 1) throw e; // each one gets two tries
      if (attempt >= ARCHIVES.length - 1) await new Promise((r) => setTimeout(r, 400));
    }
  }
}

/**
 * Who sent the transaction that created a contract. For a launchpad token that's the person using the launchpad,
 * not the launchpad itself. Finds the first block with the contract's code, 8 guesses at a time: about 70 small
 * requests and 3 seconds, so cache it for good. null when the address isn't a contract. Throws when a node fails.
 */
export async function findLaunch(token: string): Promise<{ hash: string; from: string } | null> {
  const t = token.toLowerCase();
  const tip = await rpc<string>("eth_blockNumber", []);
  if (!tip) throw new Error("No latest block");
  let without = 0, having = Number(tip) - 5; // nodes can be a few blocks apart
  if (!(await hasCode(t, having))) return null;
  while (having - without > 1) {
    const count = Math.min(8, having - without - 1), low = without, gap = having - without;
    const guesses = Array.from({ length: count }, (_, i) => low + Math.floor((gap * (i + 1)) / (count + 1)));
    const found = (await Promise.all(guesses.map((b) => hasCode(t, b)))).indexOf(true);
    if (found === -1) without = guesses[count - 1];
    else {
      having = guesses[found];
      if (found > 0) without = guesses[found - 1];
    }
  }
  const receipts = await rpc<(RawReceipt & { transactionHash: string; from: string })[]>("eth_getBlockReceipts", [`0x${having.toString(16)}`]);
  const hit = receipts?.find((r) => r.contractAddress?.toLowerCase() === t) ?? receipts?.find((r) => r.logs.some((l) => l.address.toLowerCase() === t));
  if (!hit) throw new Error("Launch transaction not found in its block");
  return { hash: hit.transactionHash, from: hit.from.toLowerCase() };
}
