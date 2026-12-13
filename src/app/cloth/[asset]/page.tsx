import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { weave } from "@/lib/cloth";
import { ENGINE_VERSION } from "@/lib/cloth/recipe";
import { explorerUrl, readRecipe } from "@/lib/solana";

export async function generateMetadata({ params }: PageProps<"/cloth/[asset]">): Promise<Metadata> {
  const { asset } = await params;
  const image = { url: `/api/cloth/${asset}`, width: 600, height: 1000, alt: "A sealed Kente cloth, re-woven from its on-chain recipe" };
  return {
    title: "Sealed reading",
    openGraph: { title: "Sealed reading · Long Loom", images: [image] },
    twitter: { card: "summary_large_image", images: [image.url] },
  };
}

export default function ClothPage({ params }: PageProps<"/cloth/[asset]">) {
  return (
    <Suspense fallback={<p className="text-dim" aria-live="polite">Reading the record from Solana…</p>}>
      <Record params={params} />
    </Suspense>
  );
}

const money = (x: number) =>
  `$${x >= 1 ? Math.round(x).toLocaleString("en") : x.toLocaleString("en", { maximumSignificantDigits: 4 })}`;
const pct = (x: number | null, signed = false) =>
  x == null ? "Not known" : `${signed && x >= 0 ? "+" : ""}${x.toLocaleString("en", { maximumFractionDigits: 2 })}%`;

async function Record({ params }: { params: PageProps<"/cloth/[asset]">["params"] }) {
  const { asset } = await params;

  let found: Awaited<ReturnType<typeof readRecipe>>;
  try {
    found = await readRecipe(asset);
  } catch (e) {
    console.error("record not found", asset, (e as Error).message);
    return (
      <div className="mx-auto flex max-w-xl flex-col gap-3 py-10">
        <h1 className="font-serif text-2xl">No sealed reading here</h1>
        <p className="text-dim">We couldn&apos;t find a Long Loom record at this address on Solana.</p>
        <Link href="/" className="text-gold underline underline-offset-4">Read a token</Link>
      </div>
    );
  }

  const { recipe, owner } = found;
  const m = recipe.metrics;
  const known = recipe.engine === ENGINE_VERSION;
  const r = known ? weave(m, recipe.date).reading : null;

  // Exactly what is stored on-chain, in plain words.
  const rows: [string, React.ReactNode][] = [
    ["Token", <Link key="t" href={`/oracle/${m.address}`} className="underline underline-offset-4 hover:text-gold">{m.symbol}</Link>],
    ["Token address", <span key="a" className="break-all font-mono text-xs">{m.address}</span>],
    ["Day (UTC)", recipe.date],
    ["Price", money(m.priceUsd)],
    ["Price change, 24h", pct(m.change24hPct, true)],
    ["Trading volume, 24h", money(m.volume24hUsd)],
    ["Liquidity", money(m.liquidityUsd)],
    ["Holders", m.holders.toLocaleString("en")],
    ["Top 10 wallets hold", `${pct(m.top10ExLpPct)} (not counting the liquidity pool)`],
    ["Liquidity pool holds", pct(m.lpPct)],
    ["Developer holds", pct(m.devPct)],
    ["Holder change, 7 days", pct(m.holderTrend7dPct, true)],
    ["Biggest wallets", m.topHolderShares.length ? m.topHolderShares.map((s) => `${s}%`).join(", ") : "Not known"],
    ["Data fetched", recipe.fetchedAt ? `${recipe.fetchedAt.slice(0, 16).replace("T", " ")} UTC` : "Not recorded"],
    ["Source fingerprint", recipe.sourceHash ? <span key="h" className="break-all font-mono text-xs">{recipe.sourceHash}</span> : "Not recorded"],
    ["Weaving rules", `Version ${recipe.engine}`],
  ];

  return (
    <div className="grid gap-8 md:grid-cols-[minmax(0,340px)_1fr] md:items-start">
      <figure className="flex flex-col gap-2">
        <Image
          src={`/api/cloth/${asset}`}
          alt={`Sealed Kente cloth for ${m.symbol} on ${recipe.date}`}
          width={600}
          height={1000}
          unoptimized
          priority
          className="h-auto w-full rounded-lg border border-line"
        />
        <figcaption className="text-xs text-dim">Re-woven just now from the recipe stored on Solana.</figcaption>
      </figure>

      <div className="flex flex-col gap-6">
        <section className="flex flex-col gap-2">
          <p className="text-sm text-dim">Sealed reading · {m.symbol} · {recipe.date}</p>
          {r ? (
            <>
              <h1 className="font-serif text-3xl italic sm:text-4xl">{r.twi}</h1>
              <p className="font-serif text-lg text-dim">“{r.english}”</p>
              <p className="text-xl font-semibold">{r.verdict}</p>
              <p>{r.why}</p>
            </>
          ) : (
            <h1 className="font-serif text-2xl">This record uses weaving rules version {recipe.engine}</h1>
          )}
          <div className="flex flex-wrap gap-x-5 gap-y-2 pt-2 text-sm">
            <a href={explorerUrl(asset)} target="_blank" rel="noopener noreferrer" className="text-gold underline underline-offset-4">
              Verify on Solana
            </a>
            <Link href={`/oracle/${m.address}`} className="underline underline-offset-4 hover:text-gold">
              See {m.symbol} today
            </Link>
          </div>
          <p className="text-sm text-dim">Held by wallet <span className="font-mono text-xs">{owner}</span></p>
        </section>

        <section aria-labelledby="recipe-title" className="flex flex-col gap-3">
          <h2 id="recipe-title" className="font-serif text-xl">Recorded on Solana</h2>
          <p className="text-sm text-dim">
            These numbers are stored on the record itself and can never be changed. The cloth is re-woven from them, so
            anyone can check it matches.
          </p>
          <table className="w-full text-sm">
            <tbody className="divide-y divide-line">
              {rows.map(([k, v]) => (
                <tr key={k}>
                  <th scope="row" className="w-2/5 py-2 pr-4 text-left font-normal text-dim">{k}</th>
                  <td className="py-2">{v}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </div>
  );
}
