import "server-only";
import {
  BaseError,
  ContractFunctionRevertedError,
  ContractFunctionZeroDataError,
  createPublicClient,
  getAddress,
  http,
  parseAbi,
  type Address,
  type Hex,
} from "viem";
import { base } from "viem/chains";

// Base mainnet RPC: reads a token contract's powers (owner, proxy, mint function). Reads only, never writes.
// BASE_MAINNET_RPC_URL may hold a key, so it stays server-side. The public endpoint is a slow, rate-limited fallback.
const RPC = process.env.BASE_MAINNET_RPC_URL || "https://mainnet.base.org";
const client = createPublicClient({ chain: base, transport: http(RPC, { timeout: 8000, retryCount: 1 }) });

const ZERO = "0x0000000000000000000000000000000000000000";
// EIP-1967 storage slots: keccak256("eip1967.proxy.implementation") - 1 and keccak256("eip1967.proxy.beacon") - 1
const IMPLEMENTATION_SLOT: Hex = "0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc";
const BEACON_SLOT: Hex = "0xa3f0ad74e5423aebfd80d3ef4346578335a9a72aeaee59ff6cb3582b35133d50";
// Older ZeppelinOS proxies (e.g. USDC's FiatTokenProxy): keccak256("org.zeppelinos.proxy.implementation")
const ZOS_IMPLEMENTATION_SLOT: Hex = "0x7050c9e0f4ca769c69bd3a8ef740bc37934f8e2c036e5a723fd8ee048ed3f8c3";
// `PUSH4 0x40c10f19`: the function selector of mint(address,uint256) as it appears in a contract's dispatcher
const MINT_SELECTOR_PUSH = "6340c10f19";

const ABI = parseAbi(["function owner() view returns (address)", "function implementation() view returns (address)"]);

export interface ContractInfo {
  /** "active" = an owner address can still call owner-only functions; "renounced" = owner() is zero; "none" = no owner(); null = couldn't read */
  owner: "active" | "renounced" | "none" | null;
  ownerAddress: string | null;
  /** true = an EIP-1967 proxy: the code can be swapped; null = couldn't read */
  upgradeable: boolean | null;
  /** true = the code (or its implementation) has a mint(address,uint256) entry point. A heuristic: it may be guarded. null = couldn't read */
  mintFunction: boolean | null;
}

const slotAddress = (word: Hex | undefined): Address | null => {
  if (!word || /^0x0*$/.test(word)) return null;
  const a = `0x${word.slice(-40)}`;
  return a === ZERO ? null : getAddress(a);
};

/** owner(): an address, ZERO, or "none" when the function doesn't exist / reverts. Throws on network errors. */
async function readOwner(address: Address): Promise<Address | "none"> {
  try {
    return await client.readContract({ address, abi: ABI, functionName: "owner" });
  } catch (e) {
    const noFunction = e instanceof BaseError && e.walk((x) => x instanceof ContractFunctionRevertedError || x instanceof ContractFunctionZeroDataError);
    if (noFunction) return "none";
    throw e;
  }
}

const cache = new Map<string, { at: number; info: ContractInfo | null }>();
const TTL = 10 * 60_000;

/**
 * The token contract's powers, read from Base mainnet. null when the address has no code (a wallet, not a token).
 * Each field is null when it couldn't be read: the verdict shows those as "not enough data", never as a pass.
 */
export async function getContractInfo(token: string): Promise<ContractInfo | null> {
  const hit = cache.get(token);
  if (hit && Date.now() - hit.at < TTL) return hit.info;

  let address: Address;
  try {
    address = getAddress(token);
  } catch {
    return null;
  }

  let code: Hex | undefined;
  try {
    code = await client.getCode({ address });
  } catch (e) {
    console.error("base getCode failed", token, (e as Error).message);
    return { owner: null, ownerAddress: null, upgradeable: null, mintFunction: null }; // not cached: try again next time
  }
  if (!code || code === "0x") {
    cache.set(token, { at: Date.now(), info: null });
    return null;
  }

  const [owner, implSlot, beaconSlot, zosSlot] = await Promise.allSettled([
    readOwner(address),
    client.getStorageAt({ address, slot: IMPLEMENTATION_SLOT }),
    client.getStorageAt({ address, slot: BEACON_SLOT }),
    client.getStorageAt({ address, slot: ZOS_IMPLEMENTATION_SLOT }),
  ]);

  let ownerState: ContractInfo["owner"] = null;
  let ownerAddress: string | null = null;
  if (owner.status === "fulfilled") {
    if (owner.value === "none") ownerState = "none";
    else if (owner.value === ZERO) ownerState = "renounced";
    else { ownerState = "active"; ownerAddress = owner.value; }
  }

  const slot = (r: PromiseSettledResult<Hex | undefined>) => (r.status === "fulfilled" ? slotAddress(r.value) : null);
  const impl = slot(implSlot) ?? slot(zosSlot);
  const beacon = slot(beaconSlot);
  const anyFailed = [implSlot, beaconSlot, zosSlot].some((r) => r.status === "rejected");
  const upgradeable = impl || beacon ? true : anyFailed ? null : false;

  // For a proxy the logic lives in the implementation: look for the mint selector there.
  let logic: Hex | undefined = code;
  let mintFunction: boolean | null = null;
  try {
    let implAddress = impl;
    if (!implAddress && beacon) implAddress = await client.readContract({ address: beacon, abi: ABI, functionName: "implementation" });
    if (implAddress) logic = await client.getCode({ address: implAddress });
    mintFunction = logic && logic !== "0x" ? logic.toLowerCase().includes(MINT_SELECTOR_PUSH) : null;
  } catch (e) {
    console.error("base implementation read failed", token, (e as Error).message);
  }

  const info: ContractInfo = { owner: ownerState, ownerAddress, upgradeable, mintFunction };
  const complete = info.owner != null && info.upgradeable != null && info.mintFunction != null;
  if (complete) cache.set(token, { at: Date.now(), info });
  return info;
}
