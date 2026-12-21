// Safe to import anywhere, including client components (no secrets, no server-only imports).
// One Long Loom, two chains: everything chain-specific lives here.
import { SOLANA_ADDRESS, findAddress as findSolanaAddress } from "./address";

export type Chain = "solana" | "base";
export const CHAINS: readonly Chain[] = ["solana", "base"];
export const isChain = (s: string): s is Chain => (CHAINS as readonly string[]).includes(s);

export const EVM_ADDRESS = /^0x[a-fA-F0-9]{40}$/;

export interface ChainInfo {
  id: Chain;
  /** shown in the UI */
  name: string;
  /** CoinGecko onchain network id */
  network: string;
  address: RegExp;
  /** where seals are written (writes go to a test network, reads come from mainnet) */
  sealNetwork: string;
  /** server env var holding the mainnet RPC URL (may contain a key, so server only) */
  rpcEnv: string;
  explorer: { token: (a: string) => string; tx: (s: string) => string };
}

export const CHAIN: Record<Chain, ChainInfo> = {
  solana: {
    id: "solana",
    name: "Solana",
    network: "solana",
    address: SOLANA_ADDRESS,
    sealNetwork: "Solana devnet",
    rpcEnv: "SOLANA_MAINNET_RPC_URL",
    explorer: {
      token: (a) => `https://solscan.io/token/${a}`,
      tx: (s) => `https://explorer.solana.com/tx/${s}?cluster=devnet`,
    },
  },
  base: {
    id: "base",
    name: "Base",
    network: "base",
    address: EVM_ADDRESS,
    sealNetwork: "Base Sepolia",
    rpcEnv: "BASE_MAINNET_RPC_URL",
    explorer: {
      token: (a) => `https://basescan.org/token/${a}`,
      tx: (s) => `https://sepolia.basescan.org/tx/${s}`,
    },
  },
};

export const isAddressOn = (chain: Chain, s: string) => CHAIN[chain].address.test(s);

/** EVM addresses are case-insensitive: one lowercase form for URLs, cache keys and the database. */
export const normalizeAddress = (chain: Chain, a: string) => (chain === "base" ? a.toLowerCase() : a);

/** The chain an address belongs to, from its shape alone. */
export function chainOfAddress(s: string): Chain | null {
  if (EVM_ADDRESS.test(s)) return "base";
  if (SOLANA_ADDRESS.test(s)) return "solana";
  return null;
}

const BASE_LINK = /basescan\.org|dexscreener\.com\/base\/|geckoterminal\.com\/base\//i;

/**
 * Find a token in whatever was pasted: an address, a link or a `solana:` URI.
 * `0x…` → Base; base58 → Solana; Base-only sites (BaseScan, DexScreener /base/, GeckoTerminal /base/…) → Base.
 * Returns null if there is no address. Pool addresses (DexScreener) are resolved later, on the reading page.
 */
export function findToken(input: string): { chain: Chain; address: string } | null {
  const s = input.trim();
  // Hex runs (0x…) are never Solana: take them out before looking for base58, so a hash can't pass as a mint.
  const hex = s.match(/0x[a-fA-F0-9]+/g) ?? [];
  const evm = hex.filter((h) => h.length === 42).at(-1);
  const sol = findSolanaAddress(s.replace(/0x[a-fA-F0-9]+/g, " ").trim());
  if (evm && (BASE_LINK.test(s) || !sol)) return { chain: "base", address: normalizeAddress("base", evm) };
  return sol ? { chain: "solana", address: sol } : null;
}

/** The canonical reading URL. */
export const oraclePath = (chain: Chain, address: string) => `/oracle/${chain}/${encodeURIComponent(normalizeAddress(chain, address))}`;
export const previewPath = (chain: Chain, address: string) => `/api/preview/${chain}/${encodeURIComponent(normalizeAddress(chain, address))}`;

/**
 * Holder labels CoinGecko gives to liquidity pools. Solana: exactly "LP" (unchanged, so Solana cloths don't move).
 * Base also labels Uniswap v4's singleton "PoolManager" and Aerodrome pools "… AMM - A/B (…)".
 * Locking or vesting contracts (Voting Escrow, OtcVesting…) are NOT pools: they count as holders (decided 21 Dec).
 */
export function isPoolLabel(chain: Chain, label: string | null | undefined): boolean {
  if (!label) return false;
  if (chain === "solana") return label === "LP";
  return label === "LP" || label === "PoolManager" || /\bAMM\b|Slipstream|Uniswap V[234]/i.test(label);
}
