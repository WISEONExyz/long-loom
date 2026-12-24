// Rules for publishing tips and paying them. Pure: no database, no network.
import { DEPOSIT_ZAT, type Reason } from "./tips";

/** Batches go out at these hours (UTC), whether or not a tip has just arrived. */
export const BATCH_HOURS = [0, 12];
export const BATCH_TIMES = BATCH_HOURS.map((h) => `${String(h).padStart(2, "0")}:00`).join(" and ") + " UTC";
/** The contract's own limit */
export const MAX_BATCH = 50;
const HOUR_MS = 3_600_000;
/** How long after the hour a batch may still go out. Outside it we wait, so a late tip can't be published on its own. */
const WINDOW_MS = HOUR_MS;
/** A tip has to be at least this old when the batch goes out */
const MIN_AGE_MS = HOUR_MS;

/** Tips claimed before this moment may go in a batch now. null = it isn't batch time. */
export function claimedBefore(now: Date): Date | null {
  const t = now.getTime(), day = Math.floor(t / (24 * HOUR_MS)) * 24 * HOUR_MS;
  const slot = BATCH_HOURS.map((h) => day + h * HOUR_MS).find((s) => t >= s && t < s + WINDOW_MS);
  return slot === undefined ? null : new Date(slot - MIN_AGE_MS);
}

/** Puts a list in random order. `below(n)` returns a random whole number from 0 up to, not including, n. */
export function shuffle<T>(list: readonly T[], below: (n: number) => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) { const j = below(i + 1); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

/** The order the contract needs: lower case, lowest first, no repeats. */
export const sortedProof = (hashes: readonly string[]) => [...new Set(hashes.map((h) => h.toLowerCase()))].sort();

export const REWARD_ZAT = 1_000_000; // 0.01 TAZ, on top of the deposit
export type Settled = { outcome: "queued" | "refund" | null; amountZat: number; recorded: boolean };
/** What we owe for a deposit. 0 = nothing yet: a tip is paid only once it's on the public record. */
export function owedZat(d: Settled): number {
  if (d.outcome === "refund") return d.amountZat;
  return d.outcome === "queued" && d.recorded ? DEPOSIT_ZAT + REWARD_ZAT : 0;
}
/** 2000000 → "0.02". Whole-number maths, so an amount is never rounded. */
export function taz(zat: number): string {
  const s = String(zat).padStart(9, "0");
  return `${s.slice(0, -8)}.${s.slice(-8)}`.replace(/\.?0+$/, "");
}

export const isZcashTxid = (s: unknown): s is string => typeof s === "string" && /^[0-9a-f]{64}$/.test(s);
export const REASON_TEXT: Record<Reason, string> = {
  late: "paid too late", wrong_amount: "wrong amount", already_proven: "link already proven", extra: "paid twice", unknown_code: "unknown claim code",
};
