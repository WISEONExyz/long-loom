import "server-only";
import { createHash } from "node:crypto";
import { isSolanaAddress } from "./address";
import { verifySignature, witnessMessage } from "./sealMessage";
import { db } from "./supabase";

// Witnesses: other wallets that sign "Long Loom witness" for a sealed receipt. Free, off-chain, one per wallet per asset.
// We show a plain count, never a trust score.

const IP_LIMIT_PER_HOUR = 30;

export class WitnessError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

export interface Witnesses { count: number; recent: { wallet: string; at: string }[] }

export async function witnessesFor(asset: string): Promise<Witnesses> {
  const r = await db().from("witnesses").select("wallet, created_at", { count: "exact" })
    .eq("asset", asset).order("created_at", { ascending: false }).limit(8);
  if (r.error || r.count == null) throw new Error(`Supabase read witnesses failed: ${r.error?.message ?? "no count"}`);
  return { count: r.count, recent: (r.data ?? []).map((w) => ({ wallet: w.wallet as string, at: w.created_at as string })) };
}

const ipHash = (ip: string) =>
  "w:" + createHash("sha256").update(`${process.env.IP_HASH_SALT ?? "kente"}:${ip}`).digest("hex").slice(0, 30);

export async function addWitness(input: { asset: string; wallet: string; signature: string; nonce: string }, ip: string): Promise<Witnesses> {
  const { asset, wallet, signature, nonce } = input;
  if (!isSolanaAddress(asset) || !isSolanaAddress(wallet)) throw new WitnessError("Not a valid Solana address.", 400);
  if (!/^[1-9A-HJ-NP-Za-km-z]{6,24}$/.test(nonce)) throw new WitnessError("Bad nonce.", 400);
  if (!verifySignature(witnessMessage(asset, nonce), signature, wallet)) throw new WitnessError("The signature doesn't match this wallet.", 401);

  const supa = db();
  // Only receipts Long Loom sealed can be witnessed.
  const seal = await supa.from("mints").select("sealer").eq("asset", asset).eq("status", "minted").maybeSingle();
  if (seal.error) throw new Error(`Supabase read seal failed: ${seal.error.message}`);
  if (!seal.data) throw new WitnessError("No sealed receipt at this address.", 404);
  if (seal.data.sealer === wallet) throw new WitnessError("You sealed this one, so you can't also witness it.", 409);

  const hash = ipHash(ip);
  const hourAgo = new Date(Date.now() - 3_600_000).toISOString();
  const attempts = await supa.from("mint_attempts").select("id", { count: "exact", head: true }).eq("ip_hash", hash).gte("created_at", hourAgo);
  if (attempts.error || attempts.count == null) throw new Error("Supabase count witness attempts failed");
  if (attempts.count >= IP_LIMIT_PER_HOUR) throw new WitnessError("Too many witness signatures from here this hour. Try later.", 429);
  const rec = await supa.from("mint_attempts").insert({ ip_hash: hash });
  if (rec.error) throw new Error(`Supabase record attempt failed: ${rec.error.message}`);

  const ins = await supa.from("witnesses").insert({ asset, wallet, signature, nonce });
  if (ins.error?.code === "23505") throw new WitnessError("This wallet already signed as a witness.", 409);
  if (ins.error) throw new Error(`Supabase add witness failed: ${ins.error.message}`);
  return witnessesFor(asset);
}
