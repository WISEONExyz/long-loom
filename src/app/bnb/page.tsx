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
