import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { CheckForm } from "@/components/CheckForm";
import { cleanName, findCopycats, type Copycat } from "@/lib/copycats";
import { CHAIN, isChain, oraclePath, type Chain } from "@/lib/chains";
import { usd } from "@/lib/risk";

export const metadata: Metadata = { title: "Is this the real one?" };

export default function CopycatsPage({ searchParams }: PageProps<"/copycats">) {
  return (
    <div className="stack" style={{ gap: 24 }}>
      <Suspense fallback={<p className="card muted loading">Searching CoinGecko…</p>}>
        <Results searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const age = (h: number | null) =>
  h == null ? "age not known" : h < 1 ? "made under an hour ago" : h < 48 ? `made ${Math.round(h)} hours ago` : h < 24 * 60 ? `made ${Math.round(h / 24)} days ago` : `made ${Math.round(h / 24 / 30)} months ago`;
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-6)}`;

function Row({ c, chain, real }: { c: Copycat; chain: Chain; real?: boolean }) {
  const young = c.ageHours != null && c.ageHours < 24;
  const few = c.holders != null && c.holders < 100;
  return (
    <article className="card in" style={real ? { borderColor: "#1D7A3E", borderWidth: 2 } : undefined}>
      <div className="row between" style={{ gap: 12 }}>
        <div className="row" style={{ gap: 12, flexWrap: "nowrap", minWidth: 0 }}>
          {c.image
            ? /* eslint-disable-next-line @next/next/no-img-element -- remote token logo */ <img src={c.image} alt="" width={44} height={44} style={{ borderRadius: "50%", flex: "none" }} />
            : <span aria-hidden="true" className="ic" style={{ width: 44, height: 44, background: "#F4D6A0", flex: "none" }}>?</span>}
          <div style={{ minWidth: 0 }}>
            <h2 className="h3">{c.symbol} <span className="muted" style={{ fontWeight: 500, fontSize: 15 }}>{c.name}</span></h2>
            <p className="mono hint" title={c.address}>{short(c.address)}</p>
          </div>
        </div>
        <Link className={`btn small ${real ? "ink" : "line"}`} href={oraclePath(chain, c.address)}>Check it</Link>
      </div>
      <ul className="flags" style={{ marginTop: 12 }}>
        <li>
          <span className="ic" aria-hidden="true" style={{ background: c.listed ? "#1D7A3E" : "#D9C7A8", color: c.listed ? "#fff" : "#2B1A12" }}>{c.listed ? "✓" : "?"}</span>
          <span>{c.listed ? "Listed on CoinGecko" : "Not listed on CoinGecko"}</span>
        </li>
        <li>
          <span className="ic" aria-hidden="true" style={{ background: young ? "#FFB924" : "#F4D6A0" }}>{young ? "!" : "◷"}</span>
          <span>Oldest pool {age(c.ageHours)}</span>
        </li>
        <li>
          <span className="ic" aria-hidden="true" style={{ background: few ? "#FFB924" : "#F4D6A0" }}>{few ? "!" : "◎"}</span>
          <span>{c.holders == null ? "Holders not known" : `${c.holders.toLocaleString("en")} holder${c.holders === 1 ? "" : "s"}`} · pools hold {usd(c.poolUsd)}</span>
        </li>
      </ul>
    </article>
  );
}

async function Results({ searchParams }: { searchParams: PageProps<"/copycats">["searchParams"] }) {
  const sp = await searchParams;
  const name = cleanName(String(sp.name ?? ""));
  const chain: Chain = isChain(String(sp.chain ?? "")) ? (String(sp.chain) as Chain) : "solana";
  const net = CHAIN[chain].name;
  if (!name) {
    return (
      <>
        <Header title="Is this the real one?" chain={chain} />
        <div className="card"><CheckForm defaultChain={chain} /></div>
      </>
    );
  }
  await connection();
  const r = await findCopycats(name, chain).catch((e) => { console.error(e); return null; });
  if (!r) return <><Header title={`Tokens called ${name}`} chain={chain} /><p className="card err" role="alert">Couldn&apos;t search CoinGecko right now. Try again in a minute.</p></>;
  const total = (r.real ? 1 : 0) + r.others.length;
  const listedCount = (r.real ? 1 : 0) + r.others.filter((o) => o.listed).length;

  return (
    <>
      <Header chain={chain} title={total === 0 ? `No ${net} tokens called ${name}` : `${total} ${net} token${total > 1 ? "s are" : " is"} called ${name}.`} />
      {total === 0 ? (
        <p className="card muted">CoinGecko has no trading pools for a token with that exact name or symbol. Try the ticker (e.g. AVA), or paste the address.</p>
      ) : (
        <>
          <p className="card notice" style={{ padding: "14px 18px", fontSize: 15 }}>
            {r.real
              ? <>Only one is listed on CoinGecko; it&apos;s shown first. The rest share the name.</>
              : listedCount > 1
                ? <>{listedCount} of them are listed on CoinGecko, so the name alone can&apos;t tell you which one people mean.</>
                : <>None of them is listed on CoinGecko, so we can&apos;t point to a real one.</>}{" "}
            Always compare the address with the one the project itself posts.
          </p>
          <section className="grid">
            {r.real && <div className="c6"><Row c={r.real} chain={chain} real /></div>}
            {r.others.map((c) => <div key={c.address} className="c6"><Row c={c} chain={chain} /></div>)}
          </section>
        </>
      )}
      <p className="hint">Copycats reuse a popular name and logo. Searched {r.fetchedAt.slice(11, 16)} UTC · Data by Coingecko API.</p>
    </>
  );
}

function Header({ title, chain }: { title: string; chain: Chain }) {
  return (
    <section className="in">
      <p className="lbl">Copycats</p>
      <h1 className="disp h1" style={{ marginTop: 8 }}>{title}</h1>
      <p className="muted" style={{ marginTop: 10, fontSize: 17, maxWidth: 640 }}>
        Every {CHAIN[chain].name} token trading under a name. The one listed on CoinGecko, with the oldest pool and the most holders, is usually the one people mean, but check the address.
      </p>
    </section>
  );
}
