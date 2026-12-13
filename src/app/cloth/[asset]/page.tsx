import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { weave } from "@/lib/cloth";
import { ENGINE_VERSION } from "@/lib/cloth/recipe";
import { verifySealAttributes } from "@/lib/sealMessage";
import { explorerUrl, readRecipe } from "@/lib/solana";

export async function generateMetadata({ params }: PageProps<"/cloth/[asset]">): Promise<Metadata> {
  const { asset } = await params;
  const image = { url: `/api/cloth/${asset}`, width: 600, height: 1000, alt: "A sealed Kente cloth, re-woven from its on-chain recipe" };
  return {
    title: "Sealed reading",
    openGraph: { title: "Sealed reading · Long Loom", images: [image] },
    twitter: { card: "summary_large_image", images: [image.url] },
  };
}

export default function ClothPage({ params }: PageProps<"/cloth/[asset]">) {
  return (
    <Suspense fallback={<p className="card muted loading" aria-live="polite">Reading the receipt from Solana…</p>}>
      <Record params={params} />
    </Suspense>
  );
}

const money = (x: number) =>
  `$${x >= 1 ? Math.round(x).toLocaleString("en") : x.toLocaleString("en", { maximumSignificantDigits: 4 })}`;
const pct = (x: number | null, signed = false) =>
  x == null ? "Not known" : `${signed && x >= 0 ? "+" : ""}${x.toLocaleString("en", { maximumFractionDigits: 2 })}%`;

async function Record({ params }: { params: PageProps<"/cloth/[asset]">["params"] }) {
  const { asset } = await params;

  let found: Awaited<ReturnType<typeof readRecipe>>;
  try {
    found = await readRecipe(asset);
  } catch (e) {
    console.error("record not found", asset, (e as Error).message);
    return (
      <div className="card" style={{ maxWidth: 640 }}>
        <h1 className="h3">No sealed reading here</h1>
        <p className="muted" style={{ marginTop: 8 }}>We couldn&apos;t find a Long Loom receipt at this address on Solana devnet.</p>
        <Link href="/" className="btn line small" style={{ marginTop: 16 }}>Check a token</Link>
      </div>
    );
  }

  const { recipe, owner, attributes } = found;
  const sig = verifySealAttributes(attributes);
  const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;
  const m = recipe.metrics;
  const known = recipe.engine === ENGINE_VERSION;
  const r = known ? weave(m, recipe.date).reading : null;

  // Exactly what is stored on-chain, in plain words.
  const rows: [string, React.ReactNode][] = [
    ["Token", <Link key="t" href={`/oracle/${m.address}`} >{m.symbol}</Link>],
    ["Token address", <span key="a" className="mono break">{m.address}</span>],
    ["Day (UTC)", recipe.date],
    ["Price", money(m.priceUsd)],
    ["Price change, 24h", pct(m.change24hPct, true)],
    ["Trading volume, 24h", money(m.volume24hUsd)],
    ["Liquidity", money(m.liquidityUsd)],
    ["Holders", m.holders.toLocaleString("en")],
    ["Top 10 wallets hold", `${pct(m.top10ExLpPct)} (not counting the liquidity pool)`],
    ["Liquidity pool holds", pct(m.lpPct)],
    ["Developer holds", pct(m.devPct)],
    ["Holder change, 7 days", pct(m.holderTrend7dPct, true)],
    ["Biggest wallets", m.topHolderShares.length ? m.topHolderShares.map((s) => `${s}%`).join(", ") : "Not known"],
    ["Data fetched", recipe.fetchedAt ? `${recipe.fetchedAt.slice(0, 16).replace("T", " ")} UTC` : "Not recorded"],
    ["Source fingerprint", recipe.sourceHash ? <span key="h" className="mono break">{recipe.sourceHash}</span> : "Not recorded"],
    ["Weaving rules", `Version ${recipe.engine}`],
  ];

  return (
    <div className="grid">
      <figure className="card c5 in" style={{ margin: 0, padding: 16 }}>
        <Image
          src={`/api/cloth/${asset}`}
          alt={`Sealed Kente cloth for ${m.symbol} on ${recipe.date}`}
          width={600}
          height={1000}
          unoptimized
          priority
          style={{ width: "100%", height: "auto", borderRadius: 16 }}
        />
        <figcaption className="hint" style={{ marginTop: 10 }}>Re-woven just now from the recipe stored on Solana.</figcaption>
      </figure>

      <div className="c7 stack" style={{ gap: 20 }}>
        <section className="card dark in stack">
          <p className="row between"><span className="lbl">Receipt · {m.symbol} · {recipe.date}</span><span className="pill lo stamp">✓ Sealed</span></p>
          {r ? (
            <>
              <h1 className="disp h2">{r.verdict}</h1>
              <p><em lang="ak" style={{ fontFamily: "var(--font-bricolage)", fontWeight: 600 }}>{r.twi}</em> <span className="muted">— “{r.english}”</span></p>
              <p className="muted">{r.why}</p>
            </>
          ) : (
            <h1 className="disp h2">This receipt uses weaving rules version {recipe.engine}</h1>
          )}
          <div className="row mcol" style={{ gap: 10 }}>
            <a href={explorerUrl(asset)} target="_blank" rel="noopener noreferrer" className="btn gold">
              Verify on Solana
            </a>
            <Link href={`/oracle/${m.address}`} className="btn line">
              See {m.symbol} today
            </Link>
          </div>
          <p className="muted" style={{ fontSize: 14 }}>Held by wallet <span className="mono break">{owner}</span> · Solana devnet · a seal records what the data said, not an endorsement.</p>
        </section>

        <section aria-labelledby="sig-title" className="card in stack">
          <h2 id="sig-title" className="h3">Who sealed it</h2>
          {!sig.signed ? (
            <p className="muted">Sealed by Long Loom before wallet signatures were added, so there is no sealer signature on this receipt.</p>
          ) : (
            <>
              <p className="row" style={{ gap: 10 }}>
                {sig.valid
                  ? <span className="pill lo">✓ Signed by {short(sig.sealer)}</span>
                  : <span className="pill hi">✕ Signature does not match</span>}
                <span className="mono break hint">{sig.sealer}</span>
              </p>
              {(sig.caller || sig.callerLink) && (
                <p style={{ fontSize: 15 }}>
                  {sig.caller && <>Called by <strong>@{sig.caller}</strong></>}
                  {sig.caller && sig.callerLink && " · "}
                  {sig.callerLink && <a href={sig.callerLink} target="_blank" rel="noopener noreferrer nofollow ugc">the post</a>}
                  <span className="hint" style={{ display: "block" }}>Caller and source added by the person who sealed this.</span>
                </p>
              )}
              <details>
                <summary style={{ cursor: "pointer", minHeight: 44, display: "flex", alignItems: "center", fontWeight: 600 }}>How to verify</summary>
                <p className="muted" style={{ fontSize: 15 }}>
                  The sealer&apos;s wallet signed this exact message. Everything in it comes from the receipt&apos;s attributes on Solana:
                  the recipe line is the SHA-256 of the recipe attributes, one <span className="mono">key=value</span> per line. Check the
                  ed25519 signature (<span className="mono">sealerSig</span>) against the <span className="mono">sealer</span> address, or run{" "}
                  <span className="mono">npm run verify:seal {short(asset)}</span> from the repo.
                </p>
                <pre className="mono" style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", background: "#F6E9CF", padding: 12, borderRadius: 12, marginTop: 10 }}>{sig.message}</pre>
              </details>
            </>
          )}
        </section>

        <section aria-labelledby="recipe-title" className="card in">
          <h2 id="recipe-title" className="h3">Recorded on Solana</h2>
          <p className="hint" style={{ marginTop: 6 }}>
            These numbers are stored on the record itself and can never be changed. The cloth is re-woven from them, so
            anyone can check it matches.
          </p>
          <div className="scroll" style={{ marginTop: 10 }}><table className="t">
            <tbody>
              {rows.map(([k, v]) => (
                <tr key={k}>
                  <th scope="row" style={{ width: "40%", fontWeight: 500 }}>{k}</th>
                  <td>{v}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
          <p className="hint" style={{ marginTop: 10 }}>Data by Coingecko API, recorded at sealing time.</p>
        </section>
      </div>
    </div>
  );
}
