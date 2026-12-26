import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { zbEnabled } from "@/lib/zb/enabled";
import { ZEC_EDITION } from "@/lib/edition";
import { BnbForm } from "./BnbForm";
import { ClothAndTokens } from "./ClothAndTokens";

export const metadata: Metadata = {
  title: "Check a BNB token",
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

      <ClothAndTokens />
      {ZEC_EDITION && <p className="muted">Checking a Solana token instead? <Link href="/solana">Use Long Loom&apos;s Solana check</Link>.</p>}
    </div>
  );
}
