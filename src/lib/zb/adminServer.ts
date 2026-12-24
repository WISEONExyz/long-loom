import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { db } from "../supabase";
import { isZcashTxid, owedZat, REASON_TEXT, taz } from "./batch";
import { canPublish, operatorStatus } from "./registry";
import type { Reason } from "./tips";

const sha = (s: string) => createHash("sha256").update(s).digest();
/** Short secrets are refused outright, because this page lists refund addresses */
export function isAdmin(header: string | null): boolean {
  const secret = process.env.ZB_ADMIN_SECRET?.trim() ?? "";
  return secret.length >= 24 && timingSafeEqual(sha(header ?? ""), sha(`Bearer ${secret}`));
}

export type Due = { txid: string; to: string; amount: string; why: string; payoutTxid: string | null };
export type AdminView = {
  due: Due[]; paid: Due[]; queued: number;
  batch: { status: string; txHash: string | null } | null;
  chain: { operator: string; isOperator: boolean; balanceWei: string; contract: string } | { problem: string };
};

export async function adminView(): Promise<AdminView> {
  const [deposits, tips, last, chain] = await Promise.all([
    db().from("zb_deposits").select("txid, amount_zat, refund_address, outcome, reason, payout_txid").not("outcome", "is", null).order("block").limit(500),
    db().from("zb_tips").select("txid, recorded").eq("status", "queued").limit(500),
    db().from("zb_batches").select("status, tx_hash").order("created_at", { ascending: false }).limit(1).maybeSingle(),
    canPublish() ? operatorStatus().catch(() => ({ problem: "BSC testnet didn't answer." })) : { problem: "Set ZB_REGISTRY_ADDRESS and ZB_BSC_OPERATOR_KEY to publish batches." },
  ]);
  for (const r of [deposits, tips, last]) if (r.error) throw new Error(`Supabase admin read failed: ${r.error.message}`);
  const recorded = new Set(tips.data!.filter((t) => t.recorded).map((t) => t.txid));
  const all = deposits.data!.flatMap((d): Due[] => {
    const owed = owedZat({ outcome: d.outcome, amountZat: Number(d.amount_zat), recorded: recorded.has(d.txid) });
    if (!owed) return [];
    return [{ txid: d.txid, to: d.refund_address, amount: taz(owed), payoutTxid: d.payout_txid,
      why: d.outcome === "queued" ? "Tip recorded: deposit plus reward" : `Refund: ${REASON_TEXT[d.reason as Reason] ?? d.reason}` }];
  });
  return {
    due: all.filter((d) => !d.payoutTxid), paid: all.filter((d) => d.payoutTxid), queued: tips.data!.filter((t) => !t.recorded).length,
    batch: last.data ? { status: last.data.status, txHash: last.data.tx_hash } : null, chain,
  };
}

/** Notes a payout made by hand. Returns a problem to show, or null when it's saved. */
export async function markPaid(txid: unknown, payout: unknown): Promise<string | null> {
  const p = typeof payout === "string" ? payout.trim().toLowerCase() : payout;
  if (!isZcashTxid(txid) || !isZcashTxid(p)) return "A Zcash transaction ID has 64 letters and numbers.";
  const known = await db().from("zb_deposits").select("txid").eq("txid", p).maybeSingle();
  if (known.error) throw new Error(`Supabase read deposit failed: ${known.error.message}`);
  if (known.data) return "That's the ID of a deposit, not of your payment.";
  const due = (await adminView()).due.some((d) => d.txid === txid);
  if (!due) return "Nothing is owed for that deposit, or it's already marked as paid.";
  const r = await db().from("zb_deposits").update({ payout_txid: p }).eq("txid", txid).is("payout_txid", null).select("txid");
  if (r.error?.code === "23505") return "That payment is already used for another deposit.";
  if (r.error) throw new Error(`Supabase save payout failed: ${r.error.message}`);
  return r.data!.length ? null : "It was just marked as paid.";
}

/** For a wrongly pasted ID. */
export async function undoPaid(txid: unknown): Promise<string | null> {
  if (!isZcashTxid(txid)) return "Bad deposit ID.";
  const r = await db().from("zb_deposits").update({ payout_txid: null }).eq("txid", txid);
  if (r.error) throw new Error(`Supabase undo payout failed: ${r.error.message}`);
  return null;
}
