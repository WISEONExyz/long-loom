import "server-only";
import { randomBytes, randomInt } from "node:crypto";
import { db } from "../supabase";
import { claimedBefore, MAX_BATCH, shuffle } from "./batch";
import { batchState, broadcast, canPublish, recordedLinks, signBatch } from "./registry";

type DbError = { code?: string; message: string } | null;
function check(error: DbError, what: string) {
  if (error) throw new Error(`Supabase ${what} failed: ${error.code ?? ""} ${error.message}`);
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** A batch that never got as far as being signed is given up after this long */
const ABANDONED_MS = 3 * 60_000;

export type BatchResult = { result: "not_set_up" | "not_time" | "nothing" | "busy" | "sent" | "recorded" | "failed"; count: number; skipped: number };
const none = (result: BatchResult["result"], skipped = 0): BatchResult => ({ result, count: 0, skipped });

/** Closes a batch. Recorded tips stay; tips from a failed one go back in the queue with a new ID next time. */
async function finish(id: string, state: "done" | "failed"): Promise<number> {
  // Tips first: if we stop half way the batch is still "sending", and this simply runs again
  const change = state === "done" ? { recorded: true } : { batch_id: null, tip_id: null };
  const r = await db().from("zb_tips").update(change).eq("batch_id", id).select("code");
  check(r.error, "update batch tips");
  check((await db().from("zb_batches").update({ status: state }).eq("id", id).eq("status", "sending")).error, "close batch");
  return r.data!.length;
}

/** Follows a sent batch for a while. "waiting" is fine: the next run picks it up. */
async function follow(b: { id: string; tx_hash: string; nonce: number }, tries: number): Promise<BatchResult> {
  for (let i = 0; ; i++) {
    const state = await batchState(b.tx_hash, b.nonce);
    if (state !== "waiting") { const count = await finish(b.id, state); return { result: state === "done" ? "recorded" : "failed", count, skipped: 0 }; }
    if (i >= tries) return none("sent");
    await sleep(1_500);
  }
}

/** Frees tips still tied to a failed batch, in case a run stopped between closing the batch and freeing them. */
async function freeStrays() {
  const r = await db().from("zb_tips").select("batch_id").eq("recorded", false).not("batch_id", "is", null).limit(200);
  check(r.error, "read assigned tips");
  if (!r.data!.length) return;
  const failed = await db().from("zb_batches").select("id").eq("status", "failed").in("id", [...new Set(r.data!.map((t) => t.batch_id))]);
  check(failed.error, "read failed batches");
  for (const b of failed.data!) await finish(b.id, "failed");
}

/** Finishes whatever an earlier run left behind. null = nothing was left. */
async function resume(): Promise<BatchResult | null> {
  const r = await db().from("zb_batches").select("id, tx_hash, raw_tx, nonce, created_at").eq("status", "sending").maybeSingle();
  check(r.error, "read open batch");
  const b = r.data;
  if (!b) return null;
  if (!b.raw_tx) {
    if (Date.now() - Date.parse(b.created_at) < ABANDONED_MS) return none("busy");
    // Close the batch before freeing its tips, and only if it's still unsigned, so a slow run can't sign it afterwards
    const closed = await db().from("zb_batches").update({ status: "failed" }).eq("id", b.id).eq("status", "sending").is("raw_tx", null).select("id");
    check(closed.error, "drop abandoned batch");
    if (!closed.data!.length) return none("busy");
    await finish(b.id, "failed");
    return null;
  }
  const state = await batchState(b.tx_hash, b.nonce);
  if (state === "waiting") await broadcast(b.raw_tx);
  return follow(b, 4);
}

/** Publishes queued tips. Scheduled runs only work at batch time; a demo run takes everything queued now. */
export async function runBatch(kind: "scheduled" | "demo"): Promise<BatchResult> {
  if (!canPublish()) return none("not_set_up");
  await freeStrays();
  const left = await resume();
  if (left) return left;

  const before = kind === "demo" ? new Date() : claimedBefore(new Date());
  if (!before) return none("not_time");

  const q = await db().from("zb_tips").select("code, token_a, token_b, proof").eq("status", "queued").eq("recorded", false).is("batch_id", null)
    .lte("created_at", before.toISOString()).order("created_at").limit(MAX_BATCH);
  check(q.error, "read queue");
  if (!q.data!.length) return none("nothing");
  // A pair the contract already lists would make it refuse the whole batch, so leave it out and report it
  const listed = await recordedLinks(q.data!.map((t) => ({ tokenA: t.token_a, tokenB: t.token_b })));
  const fresh = q.data!.filter((_, i) => !listed[i]), skipped = q.data!.length - fresh.length;
  if (!fresh.length) return none("nothing", skipped);

  const made = await db().from("zb_batches").insert({ kind }).select("id").single();
  if (made.error?.code === "23505") return none("busy");
  check(made.error, "open batch");
  const id = made.data!.id as string;

  let signed: Awaited<ReturnType<typeof signBatch>>;
  try {
    // Random order and random IDs, so neither says when a tip came in
    const tips = shuffle(fresh, randomInt).map((t) => ({ ...t, tipId: `0x${randomBytes(32).toString("hex")}` }));
    for (const t of tips) check((await db().from("zb_tips").update({ batch_id: id, tip_id: t.tipId }).eq("code", t.code).is("batch_id", null)).error, "assign tip");
    signed = await signBatch(tips.map((t) => ({ tipId: t.tipId, tokenA: t.token_a, tokenB: t.token_b, proof: t.proof })));
    const kept = await db().from("zb_batches").update({ raw_tx: signed.raw, tx_hash: signed.hash, nonce: signed.nonce }).eq("id", id).eq("status", "sending").select("id");
    check(kept.error, "save signed batch");
    if (!kept.data!.length) return none("busy"); // given up by another run, which freed the tips
  } catch (e) {
    // Not sent yet, but if the save's answer was lost it may be stored. Free the tips only if it isn't.
    const closed = await db().from("zb_batches").update({ status: "failed" }).eq("id", id).eq("status", "sending").is("raw_tx", null).select("id");
    if (closed.data?.length) await finish(id, "failed");
    throw e;
  }
  await broadcast(signed.raw);
  return { ...(await follow({ id, tx_hash: signed.hash, nonce: signed.nonce }, 12)), skipped };
}

export type PublicRecord = { tipId: string; other: string; how: "same-main-wallet" | "direct-transfer"; proof: string[]; txHash: string; paid: boolean };

/** Links on the public record for a token. [] when tips aren't set up. Never includes the code, deposit or refund address. */
export async function publicRecords(token: string): Promise<PublicRecord[]> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY || !canPublish()) return [];
  const t = token.toLowerCase();
  const sides = await Promise.all((["token_a", "token_b"] as const).map((side) =>
    db().from("zb_tips").select("tip_id, token_a, token_b, how, proof, txid, batch_id").eq(side, t).eq("recorded", true).limit(50)));
  sides.forEach((s) => check(s.error, "read records"));
  const rows = sides.flatMap((s) => s.data!);
  if (!rows.length) return [];
  const [batches, paid] = await Promise.all([
    db().from("zb_batches").select("id, tx_hash").in("id", [...new Set(rows.map((r) => r.batch_id))]),
    db().from("zb_deposits").select("txid").in("txid", rows.map((r) => r.txid)).not("payout_txid", "is", null),
  ]);
  check(batches.error, "read batches"); check(paid.error, "read payouts");
  const tx = new Map(batches.data!.map((b) => [b.id, b.tx_hash])), done = new Set(paid.data!.map((p) => p.txid));
  return rows.map((r) => ({ tipId: r.tip_id, other: r.token_a === t ? r.token_b : r.token_a, how: r.how, proof: r.proof, txHash: tx.get(r.batch_id)!, paid: done.has(r.txid) }))
    .sort((a, b) => (a.tipId < b.tipId ? -1 : 1)); // by random ID, so the order says nothing about time
}

/** Every pair on the public record, for the cloth. [] when tips aren't set up. */
export async function publicLinks(): Promise<[string, string][]> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY || !canPublish()) return [];
  const r = await db().from("zb_tips").select("token_a, token_b").eq("recorded", true).order("tip_id").limit(500);
  check(r.error, "read links");
  return r.data!.map((t) => [t.token_a, t.token_b]);
}
