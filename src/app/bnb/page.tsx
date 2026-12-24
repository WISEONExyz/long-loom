import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { zbEnabled } from "@/lib/zb/enabled";
import { KNOWN_TOKENS } from "@/lib/zb/proven";
import { BnbForm } from "./BnbForm";

export const metadata: Metadata = {
  title: "Dead Threads: check a BNB token",
  description: "Paste a BNB Chain token. See if its pool is dead, and any proven money trail behind it.",
};

export default function BnbHome() {
  if (!zbEnabled()) notFound();
  return (
    <div className="stack" style={{ gap: 28 }}>
      <section className="grid" style={{ alignItems: "center" }}>
        <div className="c7 in">
          <p className="lbl">Dead Threads · BNB Chain</p>
          <h1 className="disp h1" style={{ marginTop: 10 }}>See where the money went.</h1>
          <p className="muted" style={{ marginTop: 14, fontSize: 18, maxWidth: 560 }}>
            Paste a token. See whether its pool is dead, and any money trail we can prove behind it, with every transaction to check yourself.
          </p>
        </div>
        <div className="card c5 in"><BnbForm /></div>
      </section>

      <section className="card row between in">
        <div><h2 className="h3">Know two tokens that are linked?</h2><p className="muted" style={{ marginTop: 6 }}>Send the proof privately. Test coins only.</p></div>
        <Link href="/bnb/tip" prefetch={false} className="btn ink">Send a private tip</Link>
      </section>

      <section className="card stack in" aria-labelledby="cloth">
        <h2 id="cloth" className="h3">The cloth</h2>
        <p className="muted">One thread per token. When a link between two tokens is proven, both threads go dark.</p>
        {/* eslint-disable-next-line @next/next/no-img-element -- drawn live by our own API */}
        <img src="/api/bnb/cloth" width={1200} height={1146} loading="lazy" style={{ width: "100%", height: "auto", borderRadius: 14 }}
          alt="Woven cloth with one numbered thread per token. Tokens with a proven link have dark threads joined by a red line. The full addresses are listed under it." />
        <a className="btn line" href="/api/bnb/cloth" download="dead-threads-cloth.png" style={{ alignSelf: "flex-start" }}>Download the image</a>
      </section>

      <section className="stack" aria-labelledby="proven">
        <h2 id="proven" className="h3">Checked so far</h2>
        <div className="grid">
          {KNOWN_TOKENS.map((t) => (
            <Link key={t.token} href={`/bnb/${t.token}`} prefetch={false} className="card c6 in" style={{ textDecoration: "none", color: "#2B1A12" }}>
              <span className="h3">{t.name}</span>
              <p className="mono muted break" style={{ marginTop: 6 }}>{t.token}</p>
              {t.note && <p style={{ marginTop: 6, fontSize: 14 }}>{t.note}</p>}
              {t.credit && <p className="hint" style={{ marginTop: 6 }}>{t.credit.text}</p>}
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
