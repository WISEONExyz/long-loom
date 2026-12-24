import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { zbEnabled } from "@/lib/zb/enabled";
import { Admin } from "./Admin";

export const metadata: Metadata = { title: "Payouts", robots: { index: false, follow: false } };

export default function AdminPage() {
  if (!zbEnabled()) notFound();
  return (
    <div className="stack" style={{ gap: 20, maxWidth: 760, margin: "0 auto" }}>
      <section>
        <p className="lbl">Owner only · test coins</p>
        <h1 className="disp h1" style={{ marginTop: 8 }}>Payouts.</h1>
      </section>
      <Admin />
    </div>
  );
}
