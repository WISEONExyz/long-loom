import "server-only";
import { createUmi } from "@metaplex-foundation/umi-bundle-defaults";
import { createSignerFromKeypair, generateSigner, publicKey, signerIdentity, type Umi } from "@metaplex-foundation/umi";
import { create, fetchAsset, mplCore } from "@metaplex-foundation/mpl-core";
import bs58 from "bs58";
import { fromAttributes, toAttributes, type Recipe } from "./cloth/recipe";

// Server-only: the sponsor wallet signs and pays for every mint, so users and judges need no SOL.

let _umi: Umi | null = null;
export function umi(): Umi {
  if (_umi) return _umi;
  const rpc = process.env.SOLANA_RPC_URL ?? "https://api.devnet.solana.com";
  const secret = process.env.SPONSOR_SECRET_KEY;
  if (!secret) throw new Error("SPONSOR_SECRET_KEY is not set");
  const u = createUmi(rpc).use(mplCore());
  const kp = u.eddsa.createKeypairFromSecretKey(bs58.decode(secret));
  u.use(signerIdentity(createSignerFromKeypair(u, kp)));
  _umi = u;
  return u;
}

export const cluster = () => (process.env.SOLANA_CLUSTER === "mainnet-beta" ? "mainnet-beta" : "devnet");
export const explorerUrl = (addr: string, kind: "address" | "tx" = "address") =>
  `https://solscan.io/${kind === "tx" ? "tx" : "account"}/${addr}${cluster() === "devnet" ? "?cluster=devnet" : ""}`;

/**
 * Mints one cloth as a Metaplex Core asset, in two steps so a slow confirmation can never cause a double mint:
 *   1. send → `onSent(asset, signature)` is called immediately, so the caller can record the signature
 *   2. confirm → resolves when confirmed; throws if confirmation times out (the tx may still have landed!)
 *
 * The full recipe is stored in the Attributes plugin with authority None: nobody, including us, can edit it.
 * Note: the asset's update authority (name/uri) stays with the sponsor. See CHECKLIST.md → mainnet.
 */
export async function mintCloth(
  recipe: Recipe,
  opts: { owner?: string; name: string; siteUrl: string; /** seal provenance, appended after the recipe */ extra?: { key: string; value: string }[] },
  onSent?: (asset: string, signature: string) => Promise<void>,
) {
  const u = umi();
  const asset = generateSigner(u);
  const uri = `${opts.siteUrl}/api/meta/${asset.publicKey}`;

  const blockhash = await u.rpc.getLatestBlockhash({ commitment: "confirmed" });
  const tx = create(u, {
    asset,
    name: opts.name.slice(0, 32),
    uri,
    owner: opts.owner ? publicKey(opts.owner) : u.identity.publicKey,
    plugins: [{ type: "Attributes", attributeList: [...toAttributes(recipe), ...(opts.extra ?? [])], authority: { type: "None" } }],
  }).setBlockhash(blockhash);

  const sig = await tx.send(u);
  const signature = bs58.encode(sig);
  const assetAddress = asset.publicKey.toString();
  if (onSent) await onSent(assetAddress, signature);

  const res = await u.rpc.confirmTransaction(sig, {
    commitment: "confirmed",
    strategy: { type: "blockhash", ...blockhash },
  });
  if (res.value.err) throw new MintFailed(`Transaction failed: ${JSON.stringify(res.value.err)}`);
  return { asset: assetAddress, signature };
}

/** Solana's transaction size limit, in bytes. */
export const SEAL_TX_LIMIT = 1232;

/** Size of the mint transaction for this recipe + seal attributes, built offline (no RPC, nothing sent). */
export function sealTxSize(recipe: Recipe, extra: { key: string; value: string }[]): number {
  const u = umi();
  const asset = generateSigner(u);
  const site = process.env.SITE_URL || "http://localhost:3000";
  const tx = create(u, {
    asset, name: "x".repeat(32), uri: `${site}/api/meta/${asset.publicKey}`, owner: asset.publicKey,
    plugins: [{ type: "Attributes", attributeList: [...toAttributes(recipe), ...extra], authority: { type: "None" } }],
  }).setBlockhash("11111111111111111111111111111111");
  return u.transactions.serialize(tx.build(u)).length;
}

/** The transaction definitely failed on-chain (safe to release the claim). */
export class MintFailed extends Error {}

/** True if the asset exists on-chain. Used to reconcile claims whose confirmation timed out. */
export async function assetExists(assetAddress: string): Promise<boolean> {
  const acct = await umi().rpc.getAccount(publicKey(assetAddress), { commitment: "confirmed" });
  return acct.exists;
}

/** Has this blockhash-based tx passed its expiry? If so and the asset doesn't exist, it never will. */
export async function signatureExpired(createdAtIso: string): Promise<boolean> {
  // Blockhashes live ~60–90s. Two minutes is a safe margin without tracking block heights.
  return Date.now() - new Date(createdAtIso).getTime() > 120_000;
}

/** Reads the recipe straight from the NFT's on-chain attributes. */
export async function readRecipe(assetAddress: string): Promise<{ recipe: Recipe; owner: string; name: string; attributes: { key: string; value: string }[] }> {
  const a = await fetchAsset(umi(), publicKey(assetAddress));
  const list = a.attributes?.attributeList;
  if (!list?.length) throw new Error("Not a Long Loom cloth: no recipe on-chain");
  return { recipe: fromAttributes(list), owner: a.owner.toString(), name: a.name, attributes: list };
}
