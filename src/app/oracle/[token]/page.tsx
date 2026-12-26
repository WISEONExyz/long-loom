import { SOLANA_HOME } from "@/lib/edition";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { CheckForm } from "@/components/CheckForm";
import { IconBell } from "@/components/icons";
import { Legend } from "@/components/Legend";
import { CountUp, Tilt, VerdictCard } from "@/components/motion";
import { FlagIcon, LevelPill } from "@/components/risk-ui";
import { SealButton, SealPanel } from "@/components/SealPanel";
import { ShareButton } from "@/components/ShareButton";
import { todaysCheck, type Check } from "@/lib/check";
import { copycatSummary } from "@/lib/copycats";
import { cachedTrackRecord } from "@/lib/trackRecord";
import { poolToken } from "@/lib/coingecko";
import { legendFor } from "@/lib/legend";
import { usd, type Flag } from "@/lib/risk";
import { todaysSeal, type SealState } from "@/lib/seal";
import { ReadingError, type ReadingProblem } from "@/lib/today";

export async function generateMetadata({ params }: PageProps<"/oracle/[token]">): Promise<Metadata> {
  const { token } = await params;
  const image = { url: `/api/preview/${token}`, width: 600, height: 1000, alt: "Today's Kente cloth and verdict for this token" };
  return {
    title: "Today's verdict",
    openGraph: { title: "Today's verdict · Long Loom", images: [image] },
    twitter: { card: "summary_large_image", images: [image.url] },
  };
}

export default function OraclePage({ params }: PageProps<"/oracle/[token]">) {
  return (
    <div className="stack" style={{ gap: 20 }}>
      <div className="card" style={{ padding: 16 }}>
        <CheckForm />
      </div>
      <Suspense fallback={<Weaving />}>
        <Reading params={params} />
      </Suspense>
    </div>
  );
}

const LEVEL_KEY = { "High risk": "high", Caution: "caution", "Lower risk": "lower" } as const;
const ORDER: Record<Flag["status"], number> = { fail: 0, warn: 1, unknown: 2, pass: 3 };
const dayLabel = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const pct = (n: number) => `${n >= 10 ? Math.round(n) : n.toFixed(1)}%`;

async function Reading({ params }: { params: PageProps<"/oracle/[token]">["params"] }) {
  const { token } = await params;
  await connection(); // live data, and "today" is the request's UTC day

  let check: Check;
  try {
    check = await todaysCheck(token);
  } catch (e) {
    if (e instanceof ReadingError && e.problem === "no_data") {
      const mint = await poolToken(token); // a DexScreener link gives a pool, not a token
      if (mint) redirect(`/oracle/${mint}`);
    }
    if (e instanceof ReadingError) {
      if (e.problem !== "bad_address") console.error("reading failed", token, e.message);
      return <Problem problem={e.problem} />;
    }
    console.error("reading failed", token, e);
    return <Problem problem="unavailable" />;
  }

  // The seal panel can recover on its own (it asks again from the browser), so a failure here isn't fatal.
  let seal: SealState | null = null;
  try {
    seal = await todaysSeal(token);
  } catch (e) {
    console.error("seal state failed", token, e);
  }

  const { metrics: m, spec, reading: r, date, stale, fetchedAt, risk } = check;
  const { verdict, dumpRisk, trading, pulse } = risk;
  const flags = [...risk.flags].sort((a, b) => ORDER[a.status] - ORDER[b.status]);
  const top10 = m.top10ExLpPct;

  return (
    <>
      {stale && (
        <p className="card notice" role="status" style={{ padding: "14px 18px", fontSize: 15 }}>
          CoinGecko isn&apos;t answering right now, so this uses the last data we saved
          {fetchedAt && <> ({fetchedAt.slice(0, 16).replace("T", " ")} UTC)</>}.
        </p>
      )}

      <section className="grid" aria-label={`Verdict for ${m.symbol}`}>
        <VerdictCard level={LEVEL_KEY[verdict.level]} className="card dark c7 in">
          <div className="row between">
            <span className="lbl">Verdict · {m.symbol} · {dayLabel(date)}</span>
            <LevelPill level={verdict.level} />
          </div>
          <h1 className="disp h2" style={{ marginTop: 14 }}>{verdict.headline}.</h1>
          {top10 != null ? (
            <>
              <p className="big" style={{ marginTop: 18, color: "var(--gold-1)" }}>
                <CountUp value={top10} decimals={top10 >= 10 ? 1 : 2} />%
              </p>
              <p className="muted" style={{ marginTop: 6, fontSize: 17 }}>
                of {m.symbol} is held by the top 10 wallets, not counting the liquidity pool.
              </p>
            </>
          ) : (
            <p className="muted" style={{ marginTop: 18, fontSize: 17 }}>
              Who holds {m.symbol}: not enough data.
              {check.top10WithPoolPct != null && <><br />Top 10 wallets, may include the pool: <strong>{pct(check.top10WithPoolPct)}</strong>. We don&apos;t count this in the verdict.</>}
            </p>
          )}
          <p style={{ marginTop: 16, fontSize: 15 }}>
            <em lang="ak" style={{ fontFamily: "var(--font-bricolage)", fontWeight: 600 }}>{r.twi}</em>{" "}
            <span className="muted">— “{r.english}”</span>
          </p>
          <div className="row mcol" style={{ marginTop: 22, gap: 10 }}>
            <SealButton />
            <Link className="btn line" href={`/watch?token=${token}`}><IconBell size={18} />Watch</Link>
            <ShareButton title={`${m.symbol}: ${verdict.level} · Long Loom`} />
          </div>
          <Suspense fallback={null}><CopycatLine symbol={m.symbol} token={token} /></Suspense>
        </VerdictCard>

        <article className="card c5 in" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
          <Tilt>
            {/* eslint-disable-next-line @next/next/no-img-element -- generated PNG, already sized */}
            <img
              src={`/api/preview/${token}`}
              alt={`${m.symbol}'s Kente cloth: ${spec.strips} strips in ${spec.mood} colours. ${r.why}`}
              width={600} height={1000}
              style={{ width: "100%", height: "auto", maxHeight: 520, objectFit: "contain", borderRadius: 16, background: "#151312" }}
            />
          </Tilt>
          <div className="row between" style={{ fontSize: 14 }}>
            <span className="muted">Today&apos;s cloth · woven from CoinGecko data</span>
            <a href="#legend">How to read it</a>
          </div>
        </article>

        <Suspense fallback={null}><TrackRecordStrip level={verdict.level} /></Suspense>

        <article className="card c4 in">
          <h2 className="h3">If they sell</h2>
          {dumpRisk ? (
            <>
              <p className="hint" style={{ marginTop: 14 }}>Top 5 wallets hold</p>
              <div className="bar" style={{ marginTop: 6 }}>
                <div style={{ width: `${Math.min(100, (dumpRisk.top5Usd / Math.max(dumpRisk.top5Usd, dumpRisk.poolUsd)) * 100)}%`, background: "#B3261E" }} />
              </div>
              <p className="num" style={{ marginTop: 6 }}>{usd(dumpRisk.top5Usd)}</p>
              <p className="hint" style={{ marginTop: 12 }}>The pool can pay out</p>
              <div className="bar" style={{ marginTop: 6 }}>
                <div style={{ width: `${Math.min(100, (dumpRisk.poolUsd / Math.max(dumpRisk.top5Usd, dumpRisk.poolUsd)) * 100)}%`, background: "#1D7A3E" }} />
              </div>
              <p className="num" style={{ marginTop: 6 }}>{usd(dumpRisk.poolUsd)}</p>
              <p style={{ marginTop: 12, fontSize: 15 }}>
                {dumpRisk.ratio >= 1 ? (
                  <>They hold <strong>{dumpRisk.ratio >= 10 ? Math.round(dumpRisk.ratio) : dumpRisk.ratio.toFixed(1)}×</strong> what the pool can pay. If they sell, most of the price goes with them.</>
                ) : (
                  <>They hold <strong>{Math.round(dumpRisk.ratio * 100)}%</strong> of what the pool can pay. A sell would still move the price.</>
                )}
              </p>
            </>
          ) : (
            <p className="muted" style={{ marginTop: 14 }}>Not enough data on the biggest wallets or the pool.</p>
          )}
        </article>

        <article className="card c4 in">
          <h2 className="h3">Red flags</h2>
          <ul className="flags" style={{ marginTop: 14 }}>
            {flags.map((f) => (
              <li key={f.id}><FlagIcon status={f.status} /><span>{f.text}</span></li>
            ))}
          </ul>
          <p className="hint" style={{ marginTop: 14 }}>
            We can&apos;t see wallets controlled by the same person. From CoinGecko{flags.some((f) => f.source === "rpc") ? "; creator powers from Solana" : ""}.
          </p>
        </article>

        <article className="card c4 in">
          <h2 className="h3">Safe trade size</h2>
          {risk.safeSizeUsd != null ? (
            <>
              <p className="num" style={{ marginTop: 14 }}>About {usd(risk.safeSizeUsd)}</p>
              <p style={{ marginTop: 8, fontSize: 15 }}>Buy more than this and you move the price over 2% yourself.</p>
              <p className="hint" style={{ marginTop: 10 }}>Estimate from pool liquidity. Keep slippage at 1–2% so bots can&apos;t skim you.</p>
            </>
          ) : (
            <p className="muted" style={{ marginTop: 14 }}>Not enough data on the pool.</p>
          )}
          <div style={{ marginTop: 16, paddingTop: 14, borderTop: "1px solid rgb(var(--line) / .14)" }}>
            <h3 className="h3" style={{ fontSize: 17 }}>Still alive?</h3>
            <p style={{ marginTop: 6, fontSize: 15 }}>
              <strong>{pulse.holders.toLocaleString("en-US")}</strong> holders · <strong>{usd(pulse.volume24hUsd)}</strong> traded in 24h ·{" "}
              {pulse.holderTrend7dPct == null ? "holder trend: not enough data"
                : <>holders this week <strong>{pulse.holderTrend7dPct >= 0 ? "+" : "−"}{pct(Math.abs(pulse.holderTrend7dPct))}</strong></>}
            </p>
          </div>
        </article>

        <article className="card c6 in">
          <h2 className="h3">Who&apos;s trading?</h2>
          {trading ? (
            <>
              <p className="num" style={{ marginTop: 14 }}>4 wallets</p>
              <p style={{ marginTop: 6, fontSize: 15 }}>
                made <strong>{pct(trading.top4SharePct)}</strong> of the volume in the last {trading.trades} trades ({trading.uniqueWallets} wallets traded,
                sells {pct(trading.sellSharePct)}). Few wallets and big volume means the volume may be fake.
              </p>
            </>
          ) : (
            <p className="muted" style={{ marginTop: 14 }}>Not enough recent trades to tell.</p>
          )}
          <p className="hint" style={{ marginTop: 10 }}>From the top pool&apos;s recent trades on CoinGecko.</p>
        </article>

        <article id="seal" className="card c6 in" style={{ scrollMarginTop: 90 }}>
          <SealPanel token={token} symbol={m.symbol} initial={seal} />
        </article>

        <article id="legend" className="card c12 in" style={{ scrollMarginTop: 90 }}>
          <Legend rows={legendFor(m, spec)} />
        </article>
      </section>

      <p className="hint">
        {m.symbol} · <span className="mono break">{token}</span>
        {fetchedAt && <> · data fetched {fetchedAt.slice(11, 16)} UTC, {date}</>} · Data by Coingecko API
      </p>
    </>
  );
}

const PROBLEMS: Record<ReadingProblem, { title: string; body: string }> = {
  bad_address: {
    title: "That isn't a Solana token address",
    body: "Check you copied the whole address. It's 32 to 44 letters and numbers.",
  },
  no_data: {
    title: "No market data for this token yet",
    body: "CoinGecko doesn't track this token. Very new tokens can take a little while to appear, and wallets or SOL itself have no token data. Try again later, or try another token.",
  },
  unavailable: {
    title: "Couldn't reach the market data",
    body: "CoinGecko didn't answer just now. Please try again in a minute.",
  },
};

function Problem({ problem }: { problem: ReadingProblem }) {
  const p = PROBLEMS[problem];
  return (
    <div className="card" style={{ maxWidth: 640 }}>
      <h1 className="h3">{p.title}</h1>
      <p className="muted" style={{ marginTop: 8 }}>{p.body}</p>
      <Link href={SOLANA_HOME} className="btn line small" style={{ marginTop: 16 }}>Check another token</Link>
    </div>
  );
}

const WEAVE = ["#E3A916", "#B3261E", "#1D7A3E", "var(--ink)", "#E3A916", "#B3261E", "#1D7A3E"];

function Weaving() {
  return (
    <div className="card" aria-busy="true" style={{ display: "flex", gap: 20, alignItems: "center" }}>
      <div aria-hidden="true" style={{ display: "flex", gap: 4, height: 72 }}>
        {WEAVE.map((c, i) => (
          <span key={i} className="strip" style={{ width: 10, borderRadius: 3, background: c, animationDelay: `${i * 90}ms` }} />
        ))}
      </div>
      <p className="muted" aria-live="polite">Weaving today&apos;s verdict from CoinGecko data…</p>
    </div>
  );
}

async function CopycatLine({ symbol, token }: { symbol: string; token: string }) {
  const c = await copycatSummary(symbol, token);
  if (!c || c.others === 0) return null;
  return (
    <p style={{ marginTop: 16, fontSize: 15 }}>
      <span className="ic" aria-hidden="true" style={{ background: "var(--caution)", color: "var(--ink)", display: "inline-grid", marginRight: 8 }}>!</span>
      {c.others} other token{c.others > 1 ? "s are" : " is"} also called {symbol}{c.realIsListed ? "; this one is listed on CoinGecko" : ""}.{" "}
      <Link href={`/copycats?name=${encodeURIComponent(symbol)}`} style={{ color: "var(--gold-1)" }}>Is this the real one?</Link>
    </p>
  );
}

const LEVEL_WORDS: Record<string, string> = { "High risk": "High-risk", Caution: "Caution", "Lower risk": "Lower-risk" };
const sgn = (x: number) => `${x >= 0 ? "+" : "−"}${Math.abs(x) >= 100 ? Math.round(Math.abs(x)).toLocaleString("en") : Math.abs(x).toFixed(1)}%`;

/** "How did past verdicts age?" Only from sealed receipts ≥ 24 h old; under 5 per level we say so and show nothing else. */
async function TrackRecordStrip({ level }: { level: string }) {
  const tr = await cachedTrackRecord().catch((e) => { console.error("track record", e); return null; });
  if (!tr) return null;
  return (
    <article className="card c12 in" aria-labelledby="track-title">
      <div className="row between">
        <h2 id="track-title" className="h3">How did past verdicts age?</h2>
        <span className="hint">From sealed readings at least {tr.minAgeHours} h old · then vs CoinGecko now</span>
      </div>
      <ul className="flags" style={{ marginTop: 12 }}>
        {tr.levels.map((l) => (
          <li key={l.level} style={l.level === level ? { background: "rgba(255,185,36,.16)", borderRadius: 12, padding: "6px 8px", margin: "0 -8px" } : undefined}>
            <LevelPill level={l.level} />
            <span>
              <Link href={`/receipts?verdict=${encodeURIComponent(l.level)}`}>Past {LEVEL_WORDS[l.level]} verdicts: <strong>{l.count}</strong> sealed</Link>
              {!l.enough ? (
                <span className="hint"> · not enough sealed readings yet (needs {tr.minSample})</span>
              ) : (
                <>
                  {l.medianPriceChangePct != null && <> · median price since <strong>{sgn(l.medianPriceChangePct)}</strong>{l.basis.price < l.count && <span className="hint"> ({l.basis.price} priced)</span>}</>}
                  {l.poolGonePct != null && <> · <strong>{l.poolGonePct}%</strong> lost their pool</>}
                  {l.holdersFallingPct != null && <> · <strong>{l.holdersFallingPct}%</strong> have fewer holders</>}
                </>
              )}
            </span>
          </li>
        ))}
      </ul>
      <p className="hint" style={{ marginTop: 10 }}>Past results don&apos;t predict this token. “Lost their pool” means pools now hold under $1,000. Data by Coingecko API.</p>
    </article>
  );
}
