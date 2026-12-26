import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { db } from "../supabase";
import { fetchPool, fetchTx, findLaunch } from "./bsc";
import { canSeeDeposits, readDeposits, TREASURY, zcashTip } from "./deposits";
import { PUBLISHED_PAIRS, savedLaunch } from "./proven";
import { claimCode, DEPOSIT_TAZ } from "./tipMemo";
import { CLAIM_MINUTES, pairKey, settle, viewOf, type Tip, type TipStore, type TipView } from "./tips";
import { verifyTip } from "./verifyTip";

export class TipError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

const CHECKS_PER_HOUR = 20;
/** One shared look at the chain, however many people are waiting */
const SCAN_EVERY_MS = 10_000;
const DAY_MS = 24 * 3_600_000;
/** A waiting page only looks back this far, to stay quick. The hourly job looks back a full day. */
const RECENT_MS = 2 * 3_600_000;
const BLOCKS_A_DAY = 3_600; // about 25 seconds each
const ALREADY = "Someone already proved this link, and only the first proof is paid. You haven't paid anything.";

type DbError = { code?: string; message: string } | null;
function check(error: DbError, what: string) {
  if (error) throw new Error(`Supabase ${what} failed: ${error.code ?? ""} ${error.message}`);
}

const store: TipStore = {
  async noteDeposit(d) {
    const ins = await db().from("zb_deposits").insert({ txid: d.txid, code: d.code, amount_zat: d.amountZat, block: d.block, block_time: d.blockTime, refund_address: d.refundAddress });
    if (!ins.error) return true;
    if (ins.error.code !== "23505") check(ins.error, "save deposit");
    const old = await db().from("zb_deposits").select("outcome").eq("txid", d.txid).single();
    check(old.error, "read deposit");
    return old.data!.outcome === null;
  },
  async getTip(code) {
    const r = await db().from("zb_tips").select("code, status, reason, txid, expires_at").eq("code", code).maybeSingle();
    check(r.error, "read tip");
    return r.data ? ({ code: r.data.code, status: r.data.status, reason: r.data.reason, txid: r.data.txid, expiresAt: r.data.expires_at } as Tip) : null;
  },
  async settleTip(d, to, reason) {
    const r = await db().from("zb_tips").update({ status: to, reason, txid: d.txid, refund_address: d.refundAddress }).eq("code", d.code).eq("status", "awaiting").select("code");
    if (r.error?.code === "23505" && r.error.message.includes("zb_tips_pair_idx")) return "taken";
    check(r.error, "settle tip");
    return r.data!.length ? "done" : "not_awaiting";
  },
  async closeDeposit(txid, o) {
    check((await db().from("zb_deposits").update(o).eq("txid", txid)).error, "close deposit");
  },
};

/** Counts requests by a hash that changes every day, to the hour only, so it can't be matched to a tip's exact time. */
async function limit(ip: string) {
  const now = Date.now(), hour = new Date(Math.floor(now / 3_600_000) * 3_600_000).toISOString();
  const ip_hash = createHash("sha256").update(`${process.env.IP_HASH_SALT ?? "zb"}:zb:${hour.slice(0, 10)}:${ip}`).digest("hex").slice(0, 32);
  const seen = await db().from("zb_attempts").select("id", { count: "exact", head: true }).eq("ip_hash", ip_hash).eq("hour", hour);
  if (seen.error || seen.count === null) throw new Error("Supabase count attempts failed. Has 003_zb.sql been run?");
  if (seen.count >= CHECKS_PER_HOUR) throw new TipError("Too many tries from here this hour. Try again later.", 429);
  check((await db().from("zb_attempts").insert({ ip_hash, hour })).error, "record attempt");
  await db().from("zb_attempts").delete().lt("hour", new Date(now - DAY_MS).toISOString());
}

export type Claim = { code: string; to: string; amount: string; expiresAt: string; text: string };

/** Step 1: check the proof. Only a proven, unclaimed link gets a code to pay with. */
export async function createClaim(input: { tokenA: unknown; tokenB: unknown; hashes: unknown }, ip: string): Promise<Claim> {
  // Never ask for a deposit we couldn't see arrive
  if (!canSeeDeposits()) throw new TipError("Tips aren't set up on this server yet.", 503);
  await limit(ip);
  const v = await verifyTip(input, { fetchTx, fetchPool, findLaunch: async (t) => savedLaunch(t) ?? findLaunch(t) });
  if (!v.ok) throw new TipError(v.problem, 422);

  const pair_key = pairKey(v.tokenA, v.tokenB);
  if (PUBLISHED_PAIRS.has(pair_key)) throw new TipError(ALREADY, 409);
  const taken = await db().from("zb_tips").select("code").eq("pair_key", pair_key).eq("status", "queued").maybeSingle();
  check(taken.error, "read pair");
  if (taken.data) throw new TipError(ALREADY, 409);

  const code = claimCode(randomBytes(16)), tip = await zcashTip();
  const expiresAt = new Date(Date.now() + CLAIM_MINUTES * 60_000).toISOString();
  check((await db().from("zb_tips").insert({
    code, pair_key, token_a: v.tokenA, token_b: v.tokenB, how: v.link.how, proof: v.link.proof, from_block: tip - 5, expires_at: expiresAt,
  })).error, "save claim");
  return { code, to: TREASURY, amount: DEPOSIT_TAZ, expiresAt, text: v.text };
}

/** Reads new deposits and settles them. `wide` looks back a full day even when nobody is waiting. */
export async function scanDeposits(wide = false): Promise<{ seen: number; settled: number }> {
  let from: number;
  if (wide) from = (await zcashTip()) - BLOCKS_A_DAY;
  else {
    const r = await db().from("zb_tips").select("from_block").eq("status", "awaiting").gte("created_at", new Date(Date.now() - RECENT_MS).toISOString()).order("from_block").limit(1).maybeSingle();
    check(r.error, "read waiting tips");
    if (!r.data) return { seen: 0, settled: 0 };
    from = r.data.from_block;
  }
  const deposits = (await readDeposits(from)).sort((a, b) => a.block - b.block); // first come, first served
  let settled = 0;
  for (const d of deposits) if (await settle(store, d)) settled++;
  return { seen: deposits.length, settled };
}

let scanning: Promise<unknown> | null = null, lastScan = 0;
async function sharedScan() {
  if (!scanning && Date.now() - lastScan >= SCAN_EVERY_MS) scanning = scanDeposits().finally(() => { scanning = null; lastScan = Date.now(); });
  await scanning;
}

/** Published yet? Paid yet? Left out if 004_zb_batches.sql hasn't been run. */
async function progress(tip: Tip): Promise<{ recorded?: boolean; paid?: boolean }> {
  const [t, d] = await Promise.all([
    db().from("zb_tips").select("recorded").eq("code", tip.code).maybeSingle(),
    db().from("zb_deposits").select("payout_txid").eq("txid", tip.txid!).maybeSingle(),
  ]);
  return t.error || d.error ? {} : { recorded: !!t.data?.recorded, paid: !!d.data?.payout_txid };
}

/** What the tipster sees. null when there's no such code. */
export async function tipStatus(code: string): Promise<TipView | null> {
  const tip = await store.getTip(code);
  if (!tip) return null;
  if (tip.status !== "awaiting") return { ...viewOf(tip, new Date()), ...(await progress(tip)) };
  await sharedScan();
  return viewOf((await store.getTip(code)) ?? tip, new Date());
}
