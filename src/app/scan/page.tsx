import type { Metadata } from "next";
import { ScanView } from "@/components/ScanView";

export const metadata: Metadata = { title: "Scan" };

export default function ScanPage() {
  return (
    <div className="stack" style={{ gap: 20, maxWidth: 560, margin: "0 auto" }}>
      <section className="in">
        <p className="lbl">Scan</p>
        <h1 className="disp h1" style={{ marginTop: 8 }}>Scan a token&apos;s QR.</h1>
      </section>
      <ScanView />
    </div>
  );
}
