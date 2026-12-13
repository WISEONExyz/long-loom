// The message a sealer signs, and how anyone can check it from the chain alone.
// Pure (no secrets, no network): used by the server, the receipt page and scripts/verify-seal.ts.
import { createHash, createPublicKey, verify } from "node:crypto";
import bs58 from "bs58";

type Attr = { key: string; value: string };

/** Attributes added next to the recipe when a wallet seals. Not part of the recipe hash. */
export const SEAL_KEYS = ["sealer", "sealerSig", "caller", "callerLink", "seeker", "nonce"] as const;

/** sha256 over the recipe attributes, one `key=value` per line, in on-chain order. */
export function recipeHash(attrs: Attr[]): string {
  const recipe = attrs.filter((a) => !(SEAL_KEYS as readonly string[]).includes(a.key));
  return createHash("sha256").update(recipe.map((a) => `${a.key}=${a.value}`).join("\n")).digest("hex");
}

export interface SealFields {
  token: string;
  date: string;
  recipeHash: string;
  caller: string | null;
  callerLink: string | null;
  nonce: string;
}

export function sealMessage(f: SealFields): string {
  return [
    "Long Loom seal",
    `token: ${f.token}`,
    `date: ${f.date}`,
    `recipe: ${f.recipeHash}`,
    `caller: ${f.caller || "-"}`,
    `source: ${f.callerLink || "-"}`,
    `nonce: ${f.nonce}`,
  ].join("\n");
}

export const witnessMessage = (asset: string, nonce: string) => `Long Loom witness\nasset: ${asset}\nnonce: ${nonce}`;

/** ed25519 check of a wallet's signMessage output. Signature and key are base58. */
export function verifySignature(message: string, signatureB58: string, walletB58: string): boolean {
  try {
    const pub = bs58.decode(walletB58);
    const sig = bs58.decode(signatureB58);
    if (pub.length !== 32 || sig.length !== 64) return false;
    const key = createPublicKey({ key: { kty: "OKP", crv: "Ed25519", x: Buffer.from(pub).toString("base64url") }, format: "jwk" });
    return verify(null, Buffer.from(message, "utf8"), key, Buffer.from(sig));
  } catch {
    return false;
  }
}

/** Rebuild the signed message from an asset's on-chain attributes and check the signature. */
export function verifySealAttributes(attrs: Attr[]): { signed: false } | { signed: true; valid: boolean; sealer: string; caller: string | null; callerLink: string | null; message: string } {
  const a = Object.fromEntries(attrs.map((x) => [x.key, x.value]));
  if (!a.sealer || !a.sealerSig || !a.nonce) return { signed: false };
  const message = sealMessage({
    token: a.token,
    date: a.date,
    recipeHash: recipeHash(attrs),
    caller: a.caller || null,
    callerLink: a.callerLink || null,
    nonce: a.nonce,
  });
  return { signed: true, valid: verifySignature(message, a.sealerSig, a.sealer), sealer: a.sealer, caller: a.caller || null, callerLink: a.callerLink || null, message };
}

// Caller tags: added by the person who sealed. Strict formats, never fetched server-side.
export const CALLER = /^[A-Za-z0-9_]{1,15}$/;
export const CALLER_LINK = /^https:\/\/((x|twitter)\.com\/[A-Za-z0-9_]{1,15}\/status\/\d{1,25}|t\.me\/[A-Za-z0-9_]{3,32}\/\d{1,12})$/;

export function cleanCaller(s: string | undefined | null): string | null | false {
  const v = (s ?? "").trim().replace(/^@/, "");
  if (!v) return null;
  return CALLER.test(v) ? v : false;
}

export function cleanCallerLink(s: string | undefined | null): string | null | false {
  const v = (s ?? "").trim().replace(/[?#].*$/, "").replace(/^https:\/\/(www\.)?twitter\.com\//, "https://x.com/").replace(/^https:\/\/www\.x\.com\//, "https://x.com/");
  if (!v) return null;
  return v.length <= 200 && CALLER_LINK.test(v) ? v : false;
}
