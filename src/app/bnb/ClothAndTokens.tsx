import Link from "next/link";
import { KNOWN_TOKENS } from "@/lib/zb/proven";

/** The cloth, then every token checked so far. */
export function ClothAndTokens() {
  return (
    <>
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
            <Link key={t.token} href={`/bnb/${t.token}`} prefetch={false} className="card c6 in" style={{ textDecoration: "none", color: "var(--ink)" }}>
              <span className="h3">{t.name}</span>
              <p className="mono muted break" style={{ marginTop: 6 }}>{t.token}</p>
              {t.note && <p style={{ marginTop: 6, fontSize: 14 }}>{t.note}</p>}
              {t.credit && <p className="hint" style={{ marginTop: 6 }}>{t.credit.text}</p>}
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}
