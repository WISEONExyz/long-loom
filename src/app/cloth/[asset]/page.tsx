import { SOLANA_HOME } from "@/lib/edition";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { FlagIcon, LevelPill } from "@/components/risk-ui";
import { ShareButton } from "@/components/ShareButton";
import { WitnessPanel } from "@/components/WitnessPanel";
import { todaysCheck } from "@/lib/check";
import { weave } from "@/lib/cloth";
import { ENGINE_VERSION } from "@/lib/cloth/recipe";
import { usd, type RiskLevel } from "@/lib/risk";
import { receiptInfo } from "@/lib/seal";
import { verifySealAttributes } from "@/lib/sealMessage";
import { explorerUrl, readRecipe } from "@/lib/solana";
import { witnessesFor } from "@/lib/witness";

export async function generateMetadata({ params }: PageProps<"/cloth/[asset]">): Promise<Metadata> {
  const { asset } = await params;
  const image = { url: `/api/cloth/${asset}`, width: 600, height: 1000, alt: "A sealed Kente cloth, re-woven from its on-chain recipe" };
  return {
    title: "Sealed receipt",
    openGraph: { title: "Sealed receipt · Long Loom", images: [image] },
    twitter: { card: "summary_large_image", images: [image.url] },
  };
}

export default function ClothPage({ params }: PageProps<"/cloth/[asset]">) {
  return (
    <Suspense fallback={<p className="card muted loading" aria-live="polite">Reading the receipt from Solana…</p>}>
      <Receipt params={params} />
    </Suspense>
  );
}

const RANK: Record<RiskLevel, number> = { "Lower risk": 0, Caution: 1, "High risk": 2 };
const isLevel = (v: string | null): v is RiskLevel => v === "High risk" || v === "Caution" || v === "Lower risk";
const money = (x: number) => (x >= 1 ? usd(x) : `$${x.toLocaleString("en", { maximumSignificantDigits: 4 })}`);
const pct = (x: number | null, signed = false) =>
  x == null ? "Not known" : `${signed && x >= 0 ? "+" : ""}${x.toLocaleString("en", { maximumFractionDigits: 2 })}%`;
const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;
const when = (iso: string) =>
  `${new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}, ${new Date(iso).toISOString().slice(11, 16)} UTC`;

async function Receipt({ params }: { params: PageProps<"/cloth/[asset]">["params"] }) {
  const { asset } = await params;
  await connection(); // "now" is live

  let found: Awaited<ReturnType<typeof readRecipe>>;
  try {
    found = await readRecipe(asset);
  } catch (e) {
    console.error("receipt not found", asset, (e as Error).message);
    return (
      <div className="card" style={{ maxWidth: 640 }}>
        <h1 className="h3">No sealed reading here</h1>
        <p className="muted" style={{ marginTop: 8 }}>We couldn&apos;t find a Long Loom receipt at this address on Solana devnet.</p>
        <Link href={SOLANA_HOME} className="btn line small" style={{ marginTop: 16 }}>Check a token</Link>
      </div>
    );
  }

  const { recipe, owner, attributes } = found;
  const m = recipe.metrics;
  const sig = verifySealAttributes(attributes);
  const r = recipe.engine === ENGINE_VERSION ? weave(m, recipe.date).reading : null;
  const [info, now, witnesses] = await Promise.all([
    receiptInfo(asset).catch(() => null),
    todaysCheck(m.address).catch(() => null),
    witnessesFor(asset).catch(() => null),
  ]);
  const then = info && isLevel(info.verdict) ? info.verdict : null;
  const nowLevel = now?.risk.verdict.level ?? null;
  const worse = then != null && nowLevel != null && RANK[nowLevel] > RANK[then];
  const caller = sig.signed ? sig.caller : null;
  const sealedAt = info?.sealedAt ?? recipe.fetchedAt ?? `${recipe.date}T00:00:00Z`;
  const priceChange = now && m.priceUsd > 0 ? ((now.metrics.priceUsd - m.priceUsd) / m.priceUsd) * 100 : null;

  const rows: [string, React.ReactNode, React.ReactNode][] = [
    ["Verdict", then ? <LevelPill level={then} /> : <span className="hint">Not recorded</span>, nowLevel ? <LevelPill level={nowLevel} /> : <span className="hint">Unavailable</span>],
    ["Top 10 wallets hold", pct(m.top10ExLpPct), now ? pct(now.metrics.top10ExLpPct) : "—"],
    ["Price", money(m.priceUsd), now ? <>{money(now.metrics.priceUsd)} {priceChange != null && <span className="hint">({pct(priceChange, true)})</span>}</> : "—"],
    ["Holders", m.holders.toLocaleString("en"), now ? now.metrics.holders.toLocaleString("en") : "—"],
    ["Pool can pay out", money(m.liquidityUsd), now ? money(now.metrics.liquidityUsd) : "—"],
  ];

  // Exactly what is stored on-chain, in plain words.
  const recorded: [string, React.ReactNode][] = [
    ["Token address", <span key="a" className="mono break">{m.address}</span>],
    ["Day (UTC)", recipe.date],
    ["Price change, 24h", pct(m.change24hPct, true)],
    ["Trading volume, 24h", money(m.volume24hUsd)],
    ["Liquidity pool holds", pct(m.lpPct)],
    ["Developer holds", pct(m.devPct)],
    ["Holder change, 7 days", pct(m.holderTrend7dPct, true)],
    ["Biggest wallets", m.topHolderShares.length ? m.topHolderShares.map((s) => `${s}%`).join(", ") : "Not known"],
    ["Weaving rules", `Version ${recipe.engine}`],
  ];

  return (
    <div className="stack" style={{ gap: 22 }}>
      <section className="in">
        <p className="lbl">Receipt · sealed {when(sealedAt)}</p>
        <h1 className="disp h1" style={{ marginTop: 8 }}>
          {m.symbol} {then ? <>was {then}</> : "was sealed"}{caller ? <> when @{caller} called it</> : ""}.
        </h1>
        <p className="muted" style={{ marginTop: 10, fontSize: 17, maxWidth: 640 }}>
          A reading kept on Solana. The cloth and numbers below are rebuilt from the recipe stored on-chain, so nobody can edit
          them later. A seal records what the data said, not an endorsement.
        </p>
      </section>

      {worse && (
        <p className="card notice" role="status" style={{ padding: "14px 18px", fontSize: 15, display: "flex", gap: 10 }}>
          <FlagIcon status="fail" />
          <span><strong>It got worse.</strong> Sealed as {then}; today it reads {nowLevel}: {now?.risk.verdict.headline}.</span>
        </p>
      )}

      <section className="grid">
        <article className="card c5 in" style={{ padding: 16, position: "relative" }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- generated PNG */}
          <img src={`/api/cloth/${asset}`} alt={`${m.symbol}'s sealed Kente cloth from ${recipe.date}`} width={600} height={1000}
            style={{ width: "100%", height: "auto", maxHeight: 560, objectFit: "contain", borderRadius: 16, background: "#151312" }} />
          <div className="stamp disp" style={{ position: "absolute", top: 34, right: 30, fontSize: 22, color: "#B3261E", background: "rgb(var(--card-rgb) / .92)", border: "3px solid #B3261E", borderRadius: 10, padding: "4px 12px" }}>
            SEALED · {new Date(`${recipe.date}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).toUpperCase()}
          </div>
          <div className="row" style={{ marginTop: 12, gap: 10 }}>
            <ShareButton title={`${m.symbol} receipt · Long Loom`} label="Share" />
            <Link className="btn ink small" href={`/oracle/${m.address}`}>Check {m.symbol} now</Link>
          </div>
        </article>

        <article className="card c7 in">
          <h2 className="h3">Then vs now</h2>
          <div className="scroll" style={{ marginTop: 8 }}>
            <table className="t">
              <thead><tr><th scope="col" style={{ width: "40%" }}><span className="sr-only">Measure</span></th><th scope="col">Sealed {recipe.date}</th><th scope="col">Now</th></tr></thead>
              <tbody>
                {rows.map(([k, a, b]) => (
                  <tr key={k}><th scope="row" style={{ fontWeight: 600, color: "var(--ink)" }}>{k}</th><td>{a}</td><td>{b}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="hint" style={{ marginTop: 8 }}>
            “Now” is fetched live from CoinGecko each time you open this{now ? "" : " (unavailable right now)"}. Data by Coingecko API.
          </p>
          {r && (
            <p style={{ marginTop: 12, fontSize: 15 }}>
              <em lang="ak" style={{ fontFamily: "var(--font-bricolage)", fontWeight: 600 }}>{r.twi}</em> <span className="muted">— “{r.english}”. {r.why}</span>
            </p>
          )}
        </article>

        <article className="card c6 in">
          <h2 className="h3">Who sealed it, and from what</h2>
          <ul className="flags" style={{ marginTop: 14 }}>
            {!sig.signed ? (
              <li><FlagIcon status="unknown" /><span>Sealed by Long Loom before wallet signatures were added. Held by <span className="mono">{short(owner)}</span>.</span></li>
            ) : (
              <li>
                <FlagIcon status={sig.valid ? "pass" : "fail"} />
                <span>Signed by <span className="mono">{short(sig.sealer)}</span> · {sig.valid ? "signature checks out" : "signature does NOT match"} · <a href="#verify">How to verify</a></span>
              </li>
            )}
            {sig.signed && (sig.caller || sig.callerLink) && (
              <li>
                <span className="ic" aria-hidden="true" style={{ background: "var(--sand)" }}>@</span>
                <span>
                  {sig.caller ? <>Called by <Link href={`/caller/${sig.caller}`}><strong>@{sig.caller}</strong></Link> · <Link href={`/caller/${sig.caller}`}>their record</Link></> : "Source"}
                  {sig.callerLink && <> · <a href={sig.callerLink} target="_blank" rel="noopener noreferrer nofollow ugc">source post</a></>}
                </span>
              </li>
            )}
            <li>
              <span className="ic" aria-hidden="true" style={{ background: "var(--sand)" }}>⚡</span>
              <span>CoinGecko data fetched {recipe.fetchedAt ? `${recipe.fetchedAt.slice(11, 16)} UTC` : "(not recorded)"}{recipe.sourceHash && <> · source hash <span className="mono">{recipe.sourceHash.slice(0, 12)}…</span></>}</span>
            </li>
            <li>
              <span className="ic" aria-hidden="true" style={{ background: "var(--sand)" }}>◎</span>
              <span>Solana devnet · asset <span className="mono">{short(asset)}</span> · <a href={explorerUrl(asset)} target="_blank" rel="noopener noreferrer">View on explorer</a></span>
            </li>
          </ul>
          {sig.signed && (sig.caller || sig.callerLink) && <p className="hint" style={{ marginTop: 14 }}>Caller and source added by the person who sealed this.</p>}
        </article>

        <article className="card c6 in">
          <WitnessPanel asset={asset} sealer={sig.signed ? sig.sealer : null} initial={witnesses} />
        </article>

        {sig.signed && (
          <article id="verify" className="card c12 in" style={{ scrollMarginTop: 90 }}>
            <h2 className="h3">How to verify</h2>
            <p className="muted" style={{ marginTop: 8, fontSize: 15 }}>
              The sealer&apos;s wallet signed this exact message. Everything in it comes from the receipt&apos;s attributes on Solana: the
              recipe line is the SHA-256 of the recipe attributes, one <span className="mono">key=value</span> per line. Check the ed25519
              signature (<span className="mono">sealerSig</span>) against the <span className="mono">sealer</span> address, or run{" "}
              <span className="mono break">npm run verify:seal {asset}</span> from the repo.
            </p>
            <pre className="mono" style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", background: "var(--inset)", padding: 12, borderRadius: 12, marginTop: 10 }}>{sig.message}</pre>
          </article>
        )}

        <article className="card c12 in">
          <h2 className="h3">Recorded on Solana</h2>
          <p className="hint" style={{ marginTop: 6 }}>Stored on the receipt itself and can never be changed. The cloth is re-woven from these numbers.</p>
          <div className="scroll" style={{ marginTop: 10 }}>
            <table className="t">
              <tbody>
                {recorded.map(([k, v]) => (
                  <tr key={k}><th scope="row" style={{ width: "40%", fontWeight: 500 }}>{k}</th><td>{v}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="hint" style={{ marginTop: 10 }}>Data by Coingecko API, recorded at sealing time · owner <span className="mono break">{owner}</span></p>
        </article>
      </section>
    </div>
  );
}
