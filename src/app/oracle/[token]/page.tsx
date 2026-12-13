import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Legend } from "@/components/Legend";
import { SealPanel } from "@/components/SealPanel";
import { legendFor } from "@/lib/legend";
import { todaysSeal, type SealState } from "@/lib/seal";
import { ReadingError, todaysReading, type ReadingProblem } from "@/lib/today";

export async function generateMetadata({ params }: PageProps<"/oracle/[token]">): Promise<Metadata> {
  const { token } = await params;
  const image = { url: `/api/preview/${token}`, width: 600, height: 1000, alt: "Today's Kente cloth for this token" };
  return {
    title: "Today's reading",
    openGraph: { title: "Today's reading · Long Loom", images: [image] },
    twitter: { card: "summary_large_image", images: [image.url] },
  };
}

export default function OraclePage({ params }: PageProps<"/oracle/[token]">) {
  return (
    <Suspense fallback={<Weaving />}>
      <Reading params={params} />
    </Suspense>
  );
}

async function Reading({ params }: { params: PageProps<"/oracle/[token]">["params"] }) {
  const { token } = await params;
  await connection(); // live data, and "today" is the request's UTC day

  let reading: Awaited<ReturnType<typeof todaysReading>>;
  try {
    reading = await todaysReading(token);
  } catch (e) {
    if (e instanceof ReadingError) {
      if (e.problem !== "bad_address") console.error("reading failed", token, e.message);
      return <Problem problem={e.problem} />;
    }
    console.error("reading failed", token, e);
    return <Problem problem="unavailable" />;
  }

  // The seal panel can recover on its own (it asks again from the browser), so a failure here isn't fatal.
  let seal: SealState | null = null;
  try {
    seal = await todaysSeal(token);
  } catch (e) {
    console.error("seal state failed", token, e);
  }

  const { metrics: m, spec, reading: r, date, stale, fetchedAt } = reading;
  const tone =
    m.top10ExLpPct >= 60 || (m.devPct ?? 0) > 5 ? "text-[#e8857e]" : m.top10ExLpPct >= 30 ? "text-gold" : "text-[#7fc495]";

  return (
    <div className="flex flex-col gap-6">
      <Link href="/" className="text-sm text-dim hover:text-cream">← Read another token</Link>

      <div className="grid gap-8 md:grid-cols-[minmax(0,340px)_1fr] md:items-start">
        <figure className="flex flex-col gap-2 md:sticky md:top-6">
          <Image
            src={`/api/preview/${token}`}
            alt={`Kente cloth for ${m.symbol}: ${spec.strips} strips in ${spec.mood} colours. ${r.why}`}
            width={600}
            height={1000}
            unoptimized
            priority
            className="h-auto w-full rounded-lg border border-line"
          />
          <figcaption className="text-xs text-dim">
            {m.symbol} · woven for {date} (UTC)
            {fetchedAt && <> · data fetched {fetchedAt.slice(11, 16)} UTC</>}
          </figcaption>
        </figure>

        <div className="flex flex-col gap-6">
          <section className="flex flex-col gap-2">
            <p className="text-sm text-dim">
              {m.symbol} · <span className="font-mono text-xs">{token}</span>
            </p>
            <h1 className="font-serif text-3xl italic sm:text-4xl">{r.twi}</h1>
            <p className="font-serif text-lg text-dim">“{r.english}”</p>
            <p className={`text-xl font-semibold ${tone}`}>{r.verdict}</p>
            <p>{r.why}</p>
            {stale && (
              <p className="text-sm text-dim">
                CoinGecko isn&apos;t answering right now, so this reading uses the last data we saved
                {fetchedAt && <> ({fetchedAt.slice(0, 16).replace("T", " ")} UTC)</>}.
              </p>
            )}
          </section>

          <SealPanel token={token} symbol={m.symbol} initial={seal} />

          <Legend rows={legendFor(m, spec)} />
        </div>
      </div>
    </div>
  );
}

const PROBLEMS: Record<ReadingProblem, { title: string; body: string }> = {
  bad_address: {
    title: "That isn't a Solana token address",
    body: "Check you copied the whole address. It's 32 to 44 letters and numbers.",
  },
  no_data: {
    title: "No market data for this token yet",
    body: "CoinGecko doesn't track this token. Very new tokens can take a little while to appear. Try again later, or try another token.",
  },
  unavailable: {
    title: "Couldn't reach the market data",
    body: "CoinGecko didn't answer just now. Please try again in a minute.",
  },
};

function Problem({ problem }: { problem: ReadingProblem }) {
  const p = PROBLEMS[problem];
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-3 py-10">
      <h1 className="font-serif text-2xl">{p.title}</h1>
      <p className="text-dim">{p.body}</p>
      <Link href="/" className="text-gold underline underline-offset-4">Read another token</Link>
    </div>
  );
}

function Weaving() {
  return (
    <div className="grid gap-8 md:grid-cols-[minmax(0,340px)_1fr]" aria-busy="true">
      <div className="aspect-[3/5] w-full animate-pulse rounded-lg border border-line bg-panel" />
      <p className="text-dim" aria-live="polite">Weaving today&apos;s cloth…</p>
    </div>
  );
}
