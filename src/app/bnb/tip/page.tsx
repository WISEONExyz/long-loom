import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { zbEnabled } from "@/lib/zb/enabled";
import { TipForm } from "./TipForm";

export const metadata: Metadata = {
  title: "Send a private tip · Dead Threads",
  description: "Prove two BNB Chain tokens are linked. No name, no email, no BNB wallet.",
};

export default function TipPage() {
  if (!zbEnabled()) notFound();
  return (
    <div className="stack" style={{ gap: 20, maxWidth: 680, margin: "0 auto" }}>
      <section className="in">
        <p className="lbl">Dead Threads · test coins only</p>
        <h1 className="disp h1" style={{ marginTop: 8 }}>Prove two tokens are linked.</h1>
        <p className="muted" style={{ marginTop: 12 }}>
          We check your proof on BNB Chain first. If it holds, you pay a small refundable deposit in shielded Zcash. No name, no email, no BNB wallet.
        </p>
        <p className="hint" style={{ marginTop: 10 }}>
          You can check a proof on any device. Paying needs Chrome on a computer with the Noir wallet, set to testnet.
        </p>
      </section>
      <TipForm />
      <section className="card in">
        <h2 className="h3">What stays private, and what doesn&apos;t</h2>
        <ul style={{ margin: "12px 0 0", paddingLeft: 20, listStyle: "disc", fontSize: 15 }}>
          <li>A shielded payment hides who paid, how much, and the note inside it. We can read the note and the amount, but not your wallet&apos;s history.</li>
          <li>The note holds your refund address. We need it to pay you back. Use an address you don&apos;t use elsewhere.</li>
          <li>This makes you harder to link to a tip. It doesn&apos;t hide your internet address from us, our host or Noir&apos;s server.</li>
          <li>Once accepted, the two tokens and the transactions become public. Your claim code and refund address don&apos;t.</li>
        </ul>
      </section>
      <p className="card notice"><strong>Never report an unfixed security hole here.</strong> Publishing one could help a thief. Tell the project&apos;s own team instead.</p>
    </div>
  );
}
