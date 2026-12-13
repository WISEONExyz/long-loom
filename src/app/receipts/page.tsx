import Link from "next/link";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { MyReceipts } from "@/components/MyReceipts";
import { ReceiptCard } from "@/components/ReceiptCard";
import { latestSeals } from "@/lib/receipts";

export const metadata: Metadata = { title: "Receipts" };

export default function ReceiptsPage({ searchParams }: PageProps<"/receipts">) {
  return (
    <div className="stack" style={{ gap: 24 }}>
      <section className="in">
        <p className="lbl">Receipts</p>
        <h1 className="disp h1" style={{ marginTop: 8 }}>Readings kept on Solana.</h1>
        <p className="muted" style={{ marginTop: 10, fontSize: 17, maxWidth: 640 }}>
          Every receipt is a sealed reading: the numbers, the cloth, who signed it and who called it. Each one shows today&apos;s
          numbers next to the sealed ones.
        </p>
      </section>
      <MyReceipts />
      <section className="stack" aria-labelledby="latest">
        <Suspense fallback={<p className="muted loading">Loading the latest seals…</p>}>
          <Latest searchParams={searchParams} />
        </Suspense>
      </section>
    </div>
  );
}

const LEVELS = ["High risk", "Caution", "Lower risk"];

async function Latest({ searchParams }: { searchParams: PageProps<"/receipts">["searchParams"] }) {
  const v = (await searchParams).verdict;
  const verdict = typeof v === "string" && LEVELS.includes(v) ? v : undefined;
  await connection();
  // ?verdict= comes from the track record: the seals it counts (that verdict, sealed at least 24 h ago)
  const list = await latestSeals(verdict ? 300 : 12, verdict, verdict ? 24 : undefined).catch((e) => { console.error(e); return null; });
  const title = verdict ? `Sealed as ${verdict}, 24 h or more ago` : "Latest seals";
  const head = (
    <div className="row between">
      <h2 id="latest" className="h3">{title}{verdict && list ? ` · ${list.length}` : ""}</h2>
      {verdict && <Link className="btn line small" href="/receipts">All seals</Link>}
    </div>
  );
  if (!list) return <>{head}<p className="err" role="alert">Couldn&apos;t load seals right now.</p></>;
  if (list.length === 0) return <>{head}<p className="muted">{verdict ? "None yet." : "No seals yet. Check a token and be the first."}</p></>;
  return <>{head}<div className="grid">{list.map((r) => <div key={r.asset} className="c4 in"><ReceiptCard r={r} /></div>)}</div></>;
}
