import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TestPayment } from "./TestPayment";

export const metadata: Metadata = { title: "Test payment", robots: { index: false, follow: false } };

/** Phase 1A only. Always there in local dev; on a deploy it needs NEXT_PUBLIC_ZB_ENABLED=1. */
export default function TestPaymentPage() {
  if (process.env.NODE_ENV !== "development" && process.env.NEXT_PUBLIC_ZB_ENABLED !== "1") notFound();
  return (
    <div className="stack" style={{ gap: 20, maxWidth: 680, margin: "0 auto" }}>
      <section>
        <p className="lbl">Test coins only · Zcash testnet</p>
        <h1 className="disp h1" style={{ marginTop: 8 }}>Send a test payment.</h1>
        <p className="muted" style={{ marginTop: 12 }}>
          Sends 0.01 TAZ to the treasury with a private memo. TAZ is test money and has no value.
        </p>
      </section>
      <TestPayment />
    </div>
  );
}
