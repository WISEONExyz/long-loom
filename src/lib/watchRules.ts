// Watch rules: pure. Compare the last check of a token with this one and decide which alerts to send.
// Rules fire on the change (a line being crossed), not on every check while it stays crossed,
// and each rule fires at most once per token every 6 hours.
import type { RiskLevel } from "./risk";

export const RULES = {
  verdict: "Verdict changes",
  top10: "Top 10 wallets go above 75%",
  sells: "Sells over 65% in an hour",
  pool: "Pool drops by 30%",
  holders: "Holders fall 10% in a week",
} as const;
export type RuleId = keyof typeof RULES;
export type Rules = Record<RuleId, boolean>;
export const DEFAULT_RULES: Rules = { verdict: true, top10: true, sells: true, pool: true, holders: false };

export const COOLDOWN_MS = 6 * 3_600_000;

export interface WatchState {
  symbol: string;
  level: RiskLevel;
  headline: string;
  /** null without a holder list */
  top10: number | null;
  sellPct: number | null;
  poolUsd: number;
  /** highest pool seen since the last pool alert: a slow 30% bleed fires too, not only a sudden drop */
  poolRef: number;
  holderTrend: number | null;
  /** when the watch job last tried this token */
  checkedAt?: string;
}

export interface Alert { rule: RuleId; title: string; body: string }

const p = (n: number) => `${Math.round(n)}%`;
const money = (n: number) => (n >= 1e6 ? `$${(n / 1e6).toFixed(2)}M` : `$${Math.round(n).toLocaleString("en-US")}`);

export function rulesFrom(v: unknown): Rules {
  const o = (v && typeof v === "object" ? v : {}) as Partial<Record<RuleId, unknown>>;
  return Object.fromEntries((Object.keys(RULES) as RuleId[]).map((k) => [k, typeof o[k] === "boolean" ? o[k] : DEFAULT_RULES[k]])) as Rules;
}

/** Rules that need the holder list or holder history, which CoinGecko's free plan doesn't include */
export const HOLDER_RULES: readonly RuleId[] = ["top10", "holders"];

/** Free plan: the one token to check now, longest-waiting first. Nothing if any token was tried within the hour. */
export function duePick(tokens: { token: string; checkedAt: string | null }[], now: Date): string[] {
  const age = (t: { checkedAt: string | null }) => (t.checkedAt ? now.getTime() - Date.parse(t.checkedAt) : Infinity);
  const oldest = [...tokens].sort((a, b) => (age(a) === age(b) ? 0 : age(b) - age(a)))[0];
  // 5 minutes of slack, so a scheduler that runs a little early doesn't skip an hour
  return oldest && tokens.every((t) => age(t) >= 55 * 60_000) ? [oldest.token] : [];
}

/** The new state to store, carrying poolRef forward. */
export function nextState(prev: WatchState | null, now: Omit<WatchState, "poolRef">): WatchState {
  return { ...now, poolRef: Math.max(prev?.poolRef ?? 0, now.poolUsd) };
}

export function evaluate(
  rules: Rules,
  prev: WatchState | null,
  now: WatchState,
  lastNotified: Partial<Record<RuleId, string>>,
  at: Date,
): { alerts: Alert[]; lastNotified: Partial<Record<RuleId, string>>; state: WatchState } {
  const state = { ...now };
  if (!prev) return { alerts: [], lastNotified, state }; // first check is the baseline
  const s = now.symbol;
  const hit: Alert[] = [];

  // Gaining or losing the holder list moves the verdict without anything happening to the token
  if (prev.level !== now.level && (prev.top10 == null) === (now.top10 == null))
    hit.push({ rule: "verdict", title: `${s} · verdict now ${now.level}`, body: `Was ${prev.level}. ${now.headline}.` });
  if (prev.top10 != null && now.top10 != null && prev.top10 <= 75 && now.top10 > 75)
    hit.push({ rule: "top10", title: `${s} · top 10 wallets hold ${p(now.top10)}`, body: `Up from ${p(prev.top10)}, not counting the pool. Verdict: ${now.level}.` });
  if (now.sellPct != null && (prev.sellPct ?? 0) < 65 && now.sellPct >= 65)
    hit.push({ rule: "sells", title: `${s} · sells jumped to ${p(now.sellPct)}`, body: `${p(now.sellPct)} of the last hour's volume was selling. Verdict: ${now.level}.` });
  if (prev.poolRef > 0 && now.poolUsd < 0.7 * prev.poolRef) {
    hit.push({ rule: "pool", title: `${s} · pool down ${p((1 - now.poolUsd / prev.poolRef) * 100)}`, body: `The pool can pay out ${money(now.poolUsd)}, down from ${money(prev.poolRef)}. Verdict: ${now.level}.` });
    state.poolRef = now.poolUsd; // start again from here
  }
  if (now.holderTrend != null && (prev.holderTrend ?? 0) > -10 && now.holderTrend <= -10)
    hit.push({ rule: "holders", title: `${s} · holders down ${p(-now.holderTrend)} this week`, body: `People are leaving. Verdict: ${now.level}.` });

  const out: Alert[] = [];
  const notified = { ...lastNotified };
  for (const a of hit) {
    if (!rules[a.rule]) continue;
    const last = notified[a.rule];
    if (last && at.getTime() - Date.parse(last) < COOLDOWN_MS) continue;
    notified[a.rule] = at.toISOString();
    out.push(a);
  }
  return { alerts: out, lastNotified: notified, state };
}
