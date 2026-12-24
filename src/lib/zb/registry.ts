import "server-only";
import { createPublicClient, encodeFunctionData, http, isAddress, keccak256, parseAbi, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { sortedProof } from "./batch";

// Writes to the TipRegistry contract on BSC TESTNET. It signs only for chain 97, or a local test chain.

const ABI = parseAbi([
  "struct Tip { bytes32 tipId; address tokenA; address tokenB; bytes32 proofHash; }",
  "function recordBatch(Tip[] tips)",
  "function getTip(bytes32 tipId) view returns (Tip)",
  "function getLink(address x, address y) view returns (Tip)",
  "function proofHashOf(address tokenA, address tokenB, bytes32[] txHashes) pure returns (bytes32)",
  "function operator() view returns (address)",
]);
const ALLOWED_CHAINS = [97, 31337];
const ZERO = `0x${"0".repeat(64)}`;

export type RegistryTip = { tipId: string; tokenA: string; tokenB: string; proof: string[] };

function config() {
  const address = process.env.ZB_REGISTRY_ADDRESS?.trim() ?? "", key = process.env.ZB_BSC_OPERATOR_KEY?.trim() ?? "";
  const hex = key.startsWith("0x") ? key : `0x${key}`;
  if (!isAddress(address, { strict: false }) || !/^0x[0-9a-fA-F]{64}$/.test(hex)) return null;
  return { address, key: hex as Hex };
}
export const canPublish = () => config() !== null;

function open() {
  const c = config();
  if (!c) throw new Error("Set ZB_REGISTRY_ADDRESS and ZB_BSC_OPERATOR_KEY first");
  const client = createPublicClient({ transport: http(process.env.ZB_BSC_RPC_URL || "https://bsc-testnet-rpc.publicnode.com", { timeout: 10_000, retryCount: 2 }) });
  return { ...c, client, account: privateKeyToAccount(c.key) };
}

/** Which of these pairs the contract already lists, by tip ID. */
export async function recordedLinks(pairs: { tokenA: string; tokenB: string }[]): Promise<(string | null)[]> {
  const { client, address } = open();
  return Promise.all(pairs.map(async (p) => {
    const t = await client.readContract({ address, abi: ABI, functionName: "getLink", args: [p.tokenA as Hex, p.tokenB as Hex] });
    return t.tipId === ZERO ? null : t.tipId;
  }));
}

/** Signs a batch without sending it. The contract's own check runs first, so a bad batch fails here and costs nothing. */
export async function signBatch(tips: RegistryTip[]): Promise<{ raw: string; hash: string; nonce: number }> {
  const { client, address, account } = open();
  const chainId = await client.getChainId();
  if (!ALLOWED_CHAINS.includes(chainId)) throw new Error(`Refusing to sign for chain ${chainId}. Only BSC testnet (97) is allowed`);
  const args = await Promise.all(tips.map(async (t) => {
    const [tokenA, tokenB] = [t.tokenA.toLowerCase(), t.tokenB.toLowerCase()].sort() as [Hex, Hex];
    const proofHash = await client.readContract({ address, abi: ABI, functionName: "proofHashOf", args: [tokenA, tokenB, sortedProof(t.proof) as Hex[]] });
    return { tipId: t.tipId as Hex, tokenA, tokenB, proofHash };
  }));
  const data = encodeFunctionData({ abi: ABI, functionName: "recordBatch", args: [args] });
  const [gas, gasPrice, nonce] = await Promise.all([
    client.estimateGas({ account: account.address, to: address, data }),
    client.getGasPrice(),
    client.getTransactionCount({ address: account.address, blockTag: "latest" }),
  ]);
  const raw = await account.signTransaction({ type: "legacy", chainId, to: address, data, nonce, gas: (gas * BigInt(12)) / BigInt(10), gasPrice });
  return { raw, hash: keccak256(raw), nonce };
}

/** Sends a signed transaction. Sending the same one twice is harmless, so errors are left for `batchState` to sort out. */
export async function broadcast(raw: string): Promise<void> {
  try { await open().client.sendRawTransaction({ serializedTransaction: raw as Hex }); }
  catch (e) { console.error("batch broadcast:", (e as { shortMessage?: string }).shortMessage ?? "failed"); }
}

/** done = mined. failed = reverted, or its nonce was used by another transaction, so it can never be mined. */
export async function batchState(hash: string, nonce: number): Promise<"done" | "failed" | "waiting"> {
  const { client, account } = open();
  // Nonce first: if it has moved on and there's still no receipt afterwards, something else used it
  const used = await client.getTransactionCount({ address: account.address, blockTag: "latest" });
  const receipt = await client.getTransactionReceipt({ hash: hash as Hex }).catch((e) => { if ((e as Error).name === "TransactionReceiptNotFoundError") return null; throw e; });
  if (receipt) return receipt.status === "success" ? "done" : "failed";
  return used > nonce ? "failed" : "waiting";
}

export async function operatorStatus(): Promise<{ operator: string; isOperator: boolean; balanceWei: string; contract: string }> {
  const { client, address, account } = open();
  const [current, balance] = await Promise.all([client.readContract({ address, abi: ABI, functionName: "operator" }), client.getBalance({ address: account.address })]);
  return { operator: account.address, isOperator: current.toLowerCase() === account.address.toLowerCase(), balanceWei: String(balance), contract: address };
}
