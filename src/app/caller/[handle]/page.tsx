import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { LevelPill } from "@/components/risk-ui";
import { callerRecord, cleanHandle, ALIVE_USD } from "@/lib/caller";
import type { RiskLevel } from "@/lib/risk";

export async function generateMetadata({ params }: PageProps<"/caller/[handle]">): Promise<Metadata> {
  const h = cleanHandle((await params).handle);
  return { title: h ? `@${h}'s calls` : "Caller record" };
}

export default function CallerPage({ params }: PageProps<"/caller/[handle]">) {
  return (
    <Suspense fallback={<p className="card muted loading">Loading the record…</p>}>
      <Record params={params} />
    </Suspense>
  );
}

const isLevel = (v: string | null): v is RiskLevel => v === "High risk" || v === "Caution" || v === "Lower risk";
const signed = (x: number) => `${x >= 0 ? "+" : ""}${Math.abs(x) >= 100 ? Math.round(x).toLocaleString("en") : x.toFixed(1)}%`;
const day = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

async function Record({ params }: { params: PageProps<"/caller/[handle]">["params"] }) {
  const handle = cleanHandle((await params).handle);
  if (!handle) return <div className="card"><h1 className="h3">That isn&apos;t a valid handle</h1><p className="muted" style={{ marginTop: 8 }}>Handles are 1–15 letters, digits or underscores.</p></div>;
  await connection();
  const rec = await callerRecord(handle).catch((e) => { console.error(e); return null; });
  if (!rec) return <p className="card err" role="alert">Couldn&apos;t load this record right now. Try again in a minute.</p>;
  const { stats, calls } = rec;

  const tiles: [string, string][] = [
    [String(stats.calls), `call${stats.calls === 1 ? "" : "s"} sealed`],
    [stats.highRiskPct == null ? "—" : `${stats.highRiskPct}%`, "High risk when called"],
    [stats.medianChangePct == null ? "—" : signed(stats.medianChangePct), `median price since${stats.priced && stats.priced < stats.calls ? ` (${stats.priced} priced)` : ""}`],
    [stats.alivePct == null ? "—" : `${stats.alivePct}%`, "tokens still alive"],
  ];

  return (
    <div className="stack" style={{ gap: 22 }}>
      <section className="in">
        <p className="lbl">Caller record</p>
        <h1 className="disp h1 break" style={{ marginTop: 8 }}>@{handle}&apos;s calls</h1>
        <p className="muted" style={{ marginTop: 10, fontSize: 17, maxWidth: 640 }}>
          Every sealed reading where someone named @{handle} as the caller. Numbers only.
        </p>
      </section>

      {calls.length === 0 ? (
        <p className="card muted">No sealed readings name @{handle} yet. When you seal a reading, you can add who called it and a link to their post.</p>
      ) : (
        <>
          <section className="grid">
            {tiles.map(([n, l]) => (
              <div key={l} className="card c3 in"><p className="num">{n}</p><p className="hint" style={{ marginTop: 4 }}>{l}</p></div>
            ))}
          </section>

          <article className="card in" style={{ padding: 16 }}>
            <p className="lbl" style={{ padding: "4px 6px 12px" }}>The long cloth · one strip per call</p>
            <div style={{ display: "flex", gap: 6, overflow: "hidden", borderRadius: 14 }}>
              {calls.slice(0, 12).map((c) => (
                <Link key={c.asset} href={`/cloth/${c.asset}`} style={{ flex: 1, minWidth: 0 }} aria-label={`${c.symbol ?? "Token"} receipt, ${day(c.date)}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- generated cloth PNG */}
                  <img src={`/api/cloth/${c.asset}`} alt="" loading="lazy" style={{ width: "100%", height: 120, objectFit: "cover", display: "block" }} />
                </Link>
              ))}
            </div>
          </article>

          <article className="card in">
            <h2 className="h3">Calls</h2>
            <div className="scroll" style={{ marginTop: 8 }}>
              <table className="t" style={{ minWidth: 560 }}>
                <thead><tr>
                  <th scope="col" style={{ width: "22%" }}>Token</th><th scope="col" style={{ width: "18%" }}>Sealed</th>
                  <th scope="col" style={{ width: "24%" }}>Verdict then</th><th scope="col" style={{ width: "20%" }}>Price since</th>
                  <th scope="col" style={{ width: "16%" }}>Source</th>
                </tr></thead>
                <tbody>
                  {calls.map((c) => (
                    <tr key={c.asset}>
                      <th scope="row" style={{ textAlign: "left", padding: 12 }}><Link href={`/cloth/${c.asset}`}>{c.symbol ?? `${c.token.slice(0, 4)}…`}</Link></th>
                      <td>{day(c.date)}</td>
                      <td>{isLevel(c.verdict) ? <LevelPill level={c.verdict} /> : <span className="hint">Not recorded</span>}</td>
                      <td>
                        {c.changePct == null ? <span className="hint">Not known</span> : signed(c.changePct)}
                        {c.alive === false && <span className="hint"> · pool gone</span>}
                      </td>
                      <td>{c.callerLink ? <a href={c.callerLink} target="_blank" rel="noopener noreferrer nofollow ugc">post</a> : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="hint" style={{ marginTop: 10 }}>
              Caller and source added by the people who sealed these. “Still alive” means its pools hold at least ${ALIVE_USD.toLocaleString("en")} today.
              Prices then are from the sealed CoinGecko data; now from CoinGecko at {rec.fetchedAt.slice(11, 16)} UTC. Data by Coingecko API.
            </p>
          </article>
        </>
      )}
    </div>
  );
}
