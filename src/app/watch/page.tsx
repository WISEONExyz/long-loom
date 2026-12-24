import type { Metadata } from "next";
import { Suspense } from "react";
import { WatchView } from "@/components/WatchView";
import { byPlan, cgPlan } from "@/lib/cgPlan";

export const metadata: Metadata = { title: "Watch" };

export default function WatchPage() {
  return (
    <div className="stack" style={{ gap: 24 }}>
      <section className="in">
        <p className="lbl">Watch</p>
        <h1 className="disp h1" style={{ marginTop: 8 }}>Get told when it changes.</h1>
        <p className="muted" style={{ marginTop: 10, fontSize: 17, maxWidth: 640 }}>
          Pick the rules. Long Loom re-reads {byPlan("each token every 15 minutes", "watched tokens in turn, one an hour,")} and messages your browser or Telegram when one trips.
          No wallet needed: your list lives in this browser.
        </p>
      </section>
      <Suspense fallback={<p className="card muted loading">Loading your watch list…</p>}>
        <WatchView limited={cgPlan().demo} />
      </Suspense>
    </div>
  );
}
