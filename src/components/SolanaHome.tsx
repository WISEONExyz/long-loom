import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { CheckForm } from "@/components/CheckForm";
import { HomeCheck } from "@/components/HomeCheck";
import { InstallCard } from "@/components/Pwa";
import { LevelPill } from "@/components/risk-ui";
import { byPlan, cgPlan } from "@/lib/cgPlan";
import { todaysCheck } from "@/lib/check";
import { PROVERBS } from "@/lib/cloth/reading";

// One-tap examples, shown with today's live verdict. AVA (a few wallets hold most) and Blip (widely held) contrast.
const EXAMPLES = [
  { symbol: "AVA", address: "DKu9kykSfbN5LBfFXtNNDPaX35o4Fv6vJ9FKk7pZpump" },
  { symbol: "Blip", address: "2V1VcRwbu9qpdfApnZ8iMwX8dTjZJK8eRy55jR5Upump" },
  { symbol: "QI", address: "8TiMkgvsrat9tM2esko8zVTt99LZLpefUM4SnZaziXaQ" },
];

const STEPS = [
  { n: 1, title: "Check", body: "Paste or share an address. Get a plain verdict: who holds it, what happens if they sell, what the creator can still do." },
  { n: 2, title: "Watch", body: `Pick rules. Long Loom checks ${byPlan("every 15 minutes", "in turn, one token an hour,")} and pings your browser or Telegram when something changes.` },
  { n: 3, title: "Seal", body: "Sign with your wallet to keep today's reading on Solana, with who called it. Others can sign as witnesses." },
];

const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-6)}`;

export function SolanaHome() {
  return (
    <div className="stack" style={{ gap: 32, position: "relative" }}>
      <div className="blobs" aria-hidden="true">
        <span className="blob" style={{ width: 360, height: 360, background: "var(--gold-1)", top: -80, left: -60 }} />
        <span className="blob" style={{ width: 300, height: 300, background: "var(--gold-3)", top: 40, right: 40, animationDelay: "-6s", opacity: 0.25 }} />
        <span className="blob" style={{ width: 260, height: 260, background: "#1D7A3E", top: 260, left: "40%", animationDelay: "-11s", opacity: 0.15 }} />
      </div>

      <section className="grid" style={{ alignItems: "center", position: "relative" }}>
        <div className="c7 in">
          <p className="lbl">Before you ape</p>
          <h1 className="disp h1" style={{ marginTop: 10 }}>Check a token before the group chat does.</h1>
          <p className="muted" style={{ marginTop: 14, fontSize: 18, maxWidth: 560 }}>
            Paste an address. Long Loom tells you who holds it, what happens if they sell, and weaves it into a Kente
            cloth you can share or seal.
          </p>
        </div>
        <div className="c5">
          <div className="card in"><Suspense fallback={<CheckForm />}><HomeCheck /></Suspense></div>
          <InstallCard />
        </div>
      </section>

      <div className="marquee" aria-hidden="true">
        <div>
          {[...PROVERBS, ...PROVERBS].map((p, i) => (
            <span key={i}>{p.twi} <span style={{ fontWeight: 400 }}>· {p.english}</span></span>
          ))}
        </div>
      </div>

      <section className="stack" aria-labelledby="ex">
        <div className="row between"><h2 id="ex" className="h3">Try one</h2><span className="hint">{byPlan("Today's live verdicts", "Tap one for today's verdict")}</span></div>
        <div className="grid">
          {EXAMPLES.map((t) => (
            <div key={t.address} className="c4">
              {/* Three live checks per visit would use up the free plan's calls, so there they're plain links */}
              {cgPlan().demo ? <ExampleCard symbol={t.symbol} address={t.address} live={false} /> : (
                <Suspense fallback={<ExampleCard symbol={t.symbol} address={t.address} />}>
                  <LiveExample symbol={t.symbol} address={t.address} />
                </Suspense>
              )}
            </div>
          ))}
        </div>
      </section>

      <section className="grid" aria-label="How it works">
        {STEPS.map((s) => (
          <div key={s.n} className="card c4 in">
            <span className="num" style={{ color: "var(--step)" }}>{s.n}</span>
            <h3 className="h3" style={{ marginTop: 8 }}>{s.title}</h3>
            <p className="muted" style={{ marginTop: 6, fontSize: 15 }}>{s.body}</p>
          </div>
        ))}
      </section>
    </div>
  );
}

async function LiveExample({ symbol, address }: { symbol: string; address: string }) {
  await connection();
  const c = await todaysCheck(address).catch(() => null);
  if (!c) return <ExampleCard symbol={symbol} address={address} reason="Verdict unavailable right now" />;
  return <ExampleCard symbol={c.metrics.symbol || symbol} address={address} level={c.risk.verdict.level} reason={c.risk.verdict.headline} />;
}

function ExampleCard({ symbol, address, level, reason, live = true }: { symbol: string; address: string; live?: boolean; level?: Parameters<typeof LevelPill>[0]["level"]; reason?: string }) {
  return (
    <Link className="card in" href={`/oracle/${address}`} style={{ display: "flex", gap: 16, alignItems: "center", textDecoration: "none", color: "var(--ink)", padding: 16 }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- generated PNG thumbnail */}
      {live && <img className="thumb" src={`/api/preview/${address}`} alt="" width={72} height={72} loading="lazy" />}
      <div style={{ minWidth: 0, flex: 1 }}>
        <div className="row between" style={{ gap: 8 }}>
          <span className="h3">{symbol}</span>
          {level ? <LevelPill level={level} /> : live && <span className="pill un loading">Checking…</span>}
        </div>
        <p className="mono muted" style={{ marginTop: 2 }}>{short(address)}</p>
        <p style={{ fontSize: 14, marginTop: 4 }}>{reason ?? (live ? "Reading today's data…" : "Check its pool, recent selling and creator powers")}</p>
      </div>
    </Link>
  );
}
