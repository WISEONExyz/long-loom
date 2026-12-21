import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { CheckForm } from "@/components/CheckForm";
import { HomeCheck } from "@/components/HomeCheck";
import { InstallCard } from "@/components/Pwa";
import { LevelPill } from "@/components/risk-ui";
import { todaysCheck } from "@/lib/check";
import { CHAIN, oraclePath, previewPath, type Chain } from "@/lib/chains";
import { PROVERBS } from "@/lib/cloth/reading";

// One-tap examples, shown with today's live verdict: two on Solana, two on Base.
// AVA (a few wallets hold most) and Blip (widely held) contrast; DEGEN and BRETT are long-running Base tokens.
const EXAMPLES: { chain: Chain; symbol: string; address: string }[] = [
  { chain: "solana", symbol: "AVA", address: "DKu9kykSfbN5LBfFXtNNDPaX35o4Fv6vJ9FKk7pZpump" },
  { chain: "solana", symbol: "Blip", address: "2V1VcRwbu9qpdfApnZ8iMwX8dTjZJK8eRy55jR5Upump" },
  { chain: "base", symbol: "DEGEN", address: "0x4ed4e862860bed51a9570b96d89af5e1b0efefed" },
  { chain: "base", symbol: "BRETT", address: "0x532f27101965dd16442e59d40670faf5ebb142e4" },
];

const STEPS = [
  { n: 1, title: "Check", body: "Paste or share an address. Get a plain verdict: who holds it, what happens if they sell, what the creator can still do." },
  { n: 2, title: "Watch", body: "Pick rules. Long Loom checks every 15 minutes and pings your browser or Telegram when something changes." },
  { n: 3, title: "Seal", body: "Sign with your wallet to keep today's reading on Solana, with who called it. Others can sign as witnesses." },
];

const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-6)}`;

export default function Home() {
  return (
    <div className="stack" style={{ gap: 32, position: "relative" }}>
      <div className="blobs" aria-hidden="true">
        <span className="blob" style={{ width: 360, height: 360, background: "#FFE46D", top: -80, left: -60 }} />
        <span className="blob" style={{ width: 300, height: 300, background: "#F27F01", top: 40, right: 40, animationDelay: "-6s", opacity: 0.25 }} />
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
        <div className="row between"><h2 id="ex" className="h3">Try one</h2><span className="hint">Today&apos;s live verdicts</span></div>
        <div className="grid">
          {EXAMPLES.map((t) => (
            <div key={t.address} className="c6">
              <Suspense fallback={<ExampleCard chain={t.chain} symbol={t.symbol} address={t.address} />}>
                <LiveExample chain={t.chain} symbol={t.symbol} address={t.address} />
              </Suspense>
            </div>
          ))}
        </div>
      </section>

      <section className="grid" aria-label="How it works">
        {STEPS.map((s) => (
          <div key={s.n} className="card c4 in">
            <span className="num" style={{ color: "#B35A00" }}>{s.n}</span>
            <h3 className="h3" style={{ marginTop: 8 }}>{s.title}</h3>
            <p className="muted" style={{ marginTop: 6, fontSize: 15 }}>{s.body}</p>
          </div>
        ))}
      </section>
    </div>
  );
}

async function LiveExample({ chain, symbol, address }: { chain: Chain; symbol: string; address: string }) {
  await connection();
  const c = await todaysCheck(address, chain).catch(() => null);
  if (!c) return <ExampleCard chain={chain} symbol={symbol} address={address} reason="Verdict unavailable right now" />;
  return <ExampleCard chain={chain} symbol={c.metrics.symbol || symbol} address={address} level={c.risk.verdict.level} reason={c.risk.verdict.headline} />;
}

function ExampleCard({ chain, symbol, address, level, reason }: { chain: Chain; symbol: string; address: string; level?: Parameters<typeof LevelPill>[0]["level"]; reason?: string }) {
  return (
    <Link className="card in" href={oraclePath(chain, address)} style={{ display: "flex", gap: 16, alignItems: "center", textDecoration: "none", color: "#2B1A12", padding: 16 }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- generated PNG thumbnail */}
      <img className="thumb" src={previewPath(chain, address)} alt="" width={72} height={72} loading="lazy" />
      <div style={{ minWidth: 0, flex: 1 }}>
        <div className="row between" style={{ gap: 8 }}>
          <span className="h3">{symbol} <span className="chainbadge">{CHAIN[chain].name}</span></span>
          {level ? <LevelPill level={level} /> : <span className="pill un loading">Checking…</span>}
        </div>
        <p className="mono muted" style={{ marginTop: 2 }}>{short(address)}</p>
        <p style={{ fontSize: 14, marginTop: 4 }}>{reason ?? "Reading today's data…"}</p>
      </div>
    </Link>
  );
}
