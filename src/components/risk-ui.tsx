// Verdict and flag badges. Risk is never colour-only: every badge has a symbol and words.
import type { FlagStatus, RiskLevel } from "@/lib/risk";

export const LEVEL: Record<RiskLevel, { cls: string; sym: string }> = {
  "High risk": { cls: "hi", sym: "✕" },
  Caution: { cls: "ca", sym: "!" },
  "Lower risk": { cls: "lo", sym: "✓" },
};

export function LevelPill({ level }: { level: RiskLevel }) {
  return <span className={`pill ${LEVEL[level].cls}`}><span aria-hidden="true">{LEVEL[level].sym}</span>{level}</span>;
}

const FLAG: Record<FlagStatus, { sym: string; label: string; bg: string; fg: string }> = {
  fail: { sym: "✕", label: "Red flag", bg: "#B3261E", fg: "#fff" },
  warn: { sym: "!", label: "Warning", bg: "var(--caution)", fg: "var(--ink)" },
  pass: { sym: "✓", label: "Passes", bg: "#1D7A3E", fg: "#fff" },
  unknown: { sym: "?", label: "Not enough data", bg: "var(--unknown)", fg: "var(--ink)" },
};

export function FlagIcon({ status }: { status: FlagStatus }) {
  const f = FLAG[status];
  return <span className="ic" role="img" aria-label={f.label} style={{ background: f.bg, color: f.fg }}>{f.sym}</span>;
}
