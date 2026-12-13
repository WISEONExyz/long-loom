// Safe to import anywhere, including client components (no secrets, no server-only imports).

/** A Solana address: base58, 32–44 characters. */
export const SOLANA_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export const isSolanaAddress = (s: string) => SOLANA_ADDRESS.test(s);

/**
 * Pull a token address out of whatever was pasted: a bare address, or a link
 * (pump.fun, Solscan, DexScreener, Birdeye, CoinGecko…) or a `solana:` URI that contains one.
 * DexScreener links carry a pool address; the reading page resolves pools to their token. Returns null if there is none.
 */
export function findAddress(input: string): string | null {
  const s = input.trim();
  if (isSolanaAddress(s)) return s;
  // solana: payment URI: the token is the spl-token parameter, not the recipient
  const splToken = s.match(/[?&]spl-token=([1-9A-HJ-NP-Za-km-z]{32,44})/);
  if (splToken) return splToken[1];
  const matches = s.match(/[1-9A-HJ-NP-Za-km-z]{32,44}/g);
  return matches?.at(-1) ?? null;
}
