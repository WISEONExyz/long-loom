// Checks a tip's proof against BNB Chain, before anyone is asked to pay. The chain reads are passed in for testing.
import { findBnbAddress } from "./address";
import { findLink, formatBnb, type BnbTx, type Link, type Pool } from "./trail";

export const MAX_HASHES = 8;
export type ChainReader = {
  fetchTx(hash: string): Promise<BnbTx | null>;
  fetchPool(token: string, addHash: string): Promise<Pool | null>;
  /** null = no contract there */
  findLaunch(token: string): Promise<{ hash: string; from: string } | null>;
};
export type Verified = { ok: true; tokenA: string; tokenB: string; link: Link; text: string } | { ok: false; problem: string };

const no = (problem: string): Verified => ({ ok: false, problem });

/** Accepts bare hashes or BscScan links, in any mix. */
export const findHashes = (text: string): string[] => [...new Set((text.match(/0x[0-9a-fA-F]{64}(?![0-9a-zA-Z])/g) ?? []).map((h) => h.toLowerCase()))];

export async function verifyTip(input: { tokenA: unknown; tokenB: unknown; hashes: unknown }, chain: ChainReader): Promise<Verified> {
  const [tokenA, tokenB] = [input.tokenA, input.tokenB].map((t) => (typeof t === "string" && t.length < 300 ? findBnbAddress(t) : null));
  if (!tokenA || !tokenB) return no("Paste both token addresses. They start with 0x and have 40 more characters.");
  if (tokenA === tokenB) return no("Those are the same token. A tip links two different ones.");
  const list = Array.isArray(input.hashes) && input.hashes.every((h) => typeof h === "string" && h.length < 300) ? findHashes((input.hashes as string[]).join(" ")) : [];
  if (!list.length) return no("Add at least one BNB transaction. Its hash starts with 0x and has 64 more characters.");
  if (list.length > MAX_HASHES) return no(`Use ${MAX_HASHES} transactions at most.`);

  const found = await Promise.all(list.map((h) => chain.fetchTx(h)));
  const missing = list.filter((_, i) => !found[i]);
  if (missing.length) return no(`Not found on BNB Chain: ${missing.map((h) => `${h.slice(0, 10)}…${h.slice(-6)}`).join(", ")}.`);
  const txs = found as BnbTx[];

  // The launch can be looked up, so the tipster doesn't have to spend a slot on it
  for (const [name, token] of [["first", tokenA], ["second", tokenB]]) {
    if (txs.some((t) => t.created === token)) continue;
    const launch = await chain.findLaunch(token);
    if (!launch) return no(`There's no contract at the ${name} address, so it isn't a token.`);
    const tx = await chain.fetchTx(launch.hash);
    // Launchpads create the token from inside the transaction, so its receipt names no new contract
    if (tx) txs.push({ ...tx, created: token });
  }

  const poolOf = async (token: string) => {
    for (const t of txs) if (t.ok && !t.plain && !t.created) { const pool = await chain.fetchPool(token, t.hash); if (pool) return pool; }
    return null;
  };
  const [poolA, poolB] = await Promise.all([poolOf(tokenA), poolOf(tokenB)]);
  const link = findLink({ token: tokenA, pool: poolA }, { token: tokenB, pool: poolB }, txs);
  if (!link.linked) return no("These transactions don't prove a link. We need either a transfer of 1 BNB or more between the two creators, or one main wallet that paid both creators and got its BNB back, with both pools now empty.");
  const text = link.how === "direct-transfer"
    ? `The wallet that created one token sent ${formatBnb(link.wei)} to the wallet that created the other.`
    : "One main wallet paid both creators before launch, both sent BNB back to it, and both pools are now empty.";
  return { ok: true, tokenA, tokenB, link, text };
}
