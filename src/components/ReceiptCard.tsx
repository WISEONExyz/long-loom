import Link from "next/link";
import type { RiskLevel } from "@/lib/risk";
import { LevelPill } from "./risk-ui";

export interface ReceiptCardData {
  asset: string; token: string; symbol: string | null; date: string; verdict: string | null; caller: string | null;
}

const isLevel = (v: string | null): v is RiskLevel => v === "High risk" || v === "Caution" || v === "Lower risk";
const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

/** One sealed receipt in a list. Safe in server and client components. */
export function ReceiptCard({ r }: { r: ReceiptCardData }) {
  return (
    <Link className="card" href={`/cloth/${r.asset}`} style={{ display: "flex", gap: 16, alignItems: "center", textDecoration: "none", color: "var(--ink)", padding: 16 }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- generated PNG thumbnail */}
      <img className="thumb" src={`/api/cloth/${r.asset}`} alt="" width={72} height={72} loading="lazy" />
      <div style={{ minWidth: 0, flex: 1 }}>
        <div className="row between" style={{ gap: 8 }}>
          <span className="h3">{r.symbol ?? short(r.token)}</span>
          {isLevel(r.verdict) ? <LevelPill level={r.verdict} /> : <span className="pill un">Sealed</span>}
        </div>
        <p className="hint" style={{ marginTop: 2 }}>Sealed {r.date}{r.caller && <> · called by @{r.caller}</>}</p>
      </div>
    </Link>
  );
}
