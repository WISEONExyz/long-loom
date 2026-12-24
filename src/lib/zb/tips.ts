// The life of a tip after its proof is checked: deposit seen, matched, queued or owed back. Pure apart from the
// store it's given, so the rules can be tested without a database.
import { parseMemo } from "./tipMemo";

export const DEPOSIT_ZAT = 1_000_000; // 0.01 TAZ
export const CLAIM_MINUTES = 30;
/** Miners set block times, so allow a little drift around the deadline */
const DRIFT_MS = 2 * 60_000;

export type Reason = "late" | "wrong_amount" | "already_proven" | "extra" | "unknown_code";
export type Deposit = { txid: string; code: string; refundAddress: string; amountZat: number; block: number; blockTime: string };
export type Tip = { code: string; status: "awaiting" | "queued" | "refund"; reason: Reason | null; txid: string | null; expiresAt: string };
export type Outcome = { outcome: "queued" | "refund"; reason: Reason | null };

export interface TipStore {
  /** Saves the deposit if it's new. True when it still has no outcome. */
  noteDeposit(d: Deposit): Promise<boolean>;
  getTip(code: string): Promise<Tip | null>;
  /** Moves a tip out of "awaiting", once. "taken" = another tip for this pair is already queued. "not_awaiting" = someone was first. */
  settleTip(d: Deposit, to: "queued" | "refund", reason: Reason | null): Promise<"done" | "taken" | "not_awaiting">;
  closeDeposit(txid: string, o: Outcome): Promise<void>;
}

export const pairKey = (a: string, b: string) => [a.toLowerCase(), b.toLowerCase()].sort().join(":");

/** A payment to the treasury as a deposit, or null when its memo isn't ours. */
export function toDeposit(p: { txid: string; memo: string; amountZat: number; block: number; blockTimeS: number }): Deposit | null {
  const memo = parseMemo(p.memo);
  return memo && { txid: p.txid, code: memo.code, refundAddress: memo.refundAddress, amountZat: p.amountZat, block: p.block, blockTime: new Date(p.blockTimeS * 1000).toISOString() };
}

/** Settles one deposit. Safe to repeat: the same deposit always ends the same way. */
export async function settle(store: TipStore, d: Deposit): Promise<Outcome | null> {
  if (!(await store.noteDeposit(d))) return null;
  const close = async (o: Outcome) => { await store.closeDeposit(d.txid, o); return o; };
  const refund = (reason: Reason) => close({ outcome: "refund", reason });

  let tip = await store.getTip(d.code);
  if (!tip) return refund("unknown_code");
  if (tip.status === "awaiting") {
    const problem: Reason | null = d.amountZat !== DEPOSIT_ZAT ? "wrong_amount" : Date.parse(d.blockTime) > Date.parse(tip.expiresAt) + DRIFT_MS ? "late" : null;
    let result = await store.settleTip(d, problem ? "refund" : "queued", problem);
    let reason: Reason | null = problem;
    if (result === "taken") { reason = "already_proven"; result = await store.settleTip(d, "refund", reason); }
    if (result === "done") return close({ outcome: reason ? "refund" : "queued", reason });
    tip = await store.getTip(d.code); // another request settled it in between
  }
  // Stopped half way last time: finish with what the tip already says
  if (tip?.txid === d.txid) return close({ outcome: tip.status === "queued" ? "queued" : "refund", reason: tip.reason });
  return refund("extra");
}

export type TipView = { state: "waiting" | "expired" | "queued" | "refund"; reason: Reason | null; expiresAt: string; recorded?: boolean; paid?: boolean };
export const viewOf = (t: Tip, now: Date): TipView => ({
  state: t.status !== "awaiting" ? t.status : now.getTime() > Date.parse(t.expiresAt) + DRIFT_MS ? "expired" : "waiting",
  reason: t.reason, expiresAt: t.expiresAt,
});
