import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { cache, Suspense } from "react";
import { findBnbAddress } from "@/lib/zb/address";
import { getLaunch, getMarket, getPools } from "@/lib/zb/data";
import { publicRecords, type PublicRecord } from "@/lib/zb/batchServer";
import { zbEnabled } from "@/lib/zb/enabled";
import { findings, KNOWN_TOKENS, type Findings, type KnownToken } from "@/lib/zb/proven";
import { percent, statusOf, usd, type Status } from "@/lib/zb/status";
import { BnbForm } from "../BnbForm";

type Props = PageProps<"/bnb/[token]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { token } = await params;
  const known = KNOWN_TOKENS.find((k) => k.token === findBnbAddress(token));
  return { title: `${known?.name ?? "BNB token"} · Dead Threads`, robots: { index: false } };
}

export default function BnbTokenPage({ params }: Props) {
  if (!zbEnabled()) notFound();
  return (
    <Suspense fallback={<p className="card muted loading" aria-live="polite">Reading BNB Chain…</p>}>
      <Check params={params} />
    </Suspense>
  );
}

const PILL: Record<Status, { cls: string; sym: string }> = {
  Dead: { cls: "hi", sym: "✕" },
  Dying: { cls: "ca", sym: "!" },
  Alive: { cls: "un", sym: "•" }, // neutral on purpose: alive isn't a clean bill of health
  "Not enough data": { cls: "un", sym: "?" },
};
const scan = (kind: "tx" | "address" | "token", id: string) => `https://bscscan.com/${kind}/${id}`;
const Tx = ({ hash }: { hash: string }) => (
  <a className="mono" href={scan("tx", hash)} target="_blank" rel="noopener noreferrer" aria-label={`Transaction ${hash} on BscScan`}>{hash.slice(0, 10)}…{hash.slice(-6)}</a>
);
const when = (iso: string) => `${new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}, ${iso.slice(11, 16)} UTC`;

function TokenLink({ t }: { t: KnownToken }) {
  return (
    <span>
      <Link href={`/bnb/${t.token}`} prefetch={false}><strong>{t.name}</strong></Link>
      <span className="mono muted break" style={{ display: "block" }}>{t.token}</span>
      {t.note && <span className="hint" style={{ display: "block" }}>{t.note}</span>}
    </span>
  );
}

async function Check({ params }: Pick<Props, "params">) {
  const { token: raw } = await params;
  await connection(); // live data
  const token = findBnbAddress(raw);
  if (!token) {
    return (
      <div className="card" style={{ maxWidth: 640 }}>
        <h1 className="h3">That isn&apos;t a BNB Chain address</h1>
        <p className="muted" style={{ margin: "8px 0 16px" }}>It should start with 0x and have 40 more characters.</p>
        <BnbForm />
      </div>
    );
  }

  const [market, { pools, at, live }] = await Promise.all([getMarket(token), getPools()]);
  const { status, why } = statusOf(market);
  const known = KNOWN_TOKENS.find((k) => k.token === token);
  const unknown = "Not known";

  return (
    <div className="stack" style={{ gap: 20 }}>
      <div className="card in"><BnbForm key={token} initial={token} /></div>
      <section className="grid">
        <article className="card dark c7 in">
          <div className="row between">
            <span className="lbl">BNB Chain token</span>
            <span className={`pill ${PILL[status].cls}`}><span aria-hidden="true">{PILL[status].sym}</span>{status}</span>
          </div>
          <h1 className="disp h2 break" style={{ marginTop: 14 }}>{known?.name ?? market.name ?? "Unnamed token"}</h1>
          <p className="mono muted break" style={{ marginTop: 6 }}>{token}</p>
          {known?.note && <p style={{ marginTop: 10, fontWeight: 600 }}>{known.note}</p>}
          <p style={{ marginTop: 16, fontSize: 18 }}>{why}</p>
          <p style={{ marginTop: 16, fontSize: 15 }}><a href={scan("token", token)} target="_blank" rel="noopener noreferrer">See it on BscScan</a></p>
        </article>

        <article className="card c5 in">
          <h2 className="h3">The numbers</h2>
          <table className="t" style={{ marginTop: 8 }}>
            <tbody>
              {([
                ["In its pools", market.poolUsd === null ? unknown : usd(market.poolUsd)],
                ["Trades in 24 hours", market.trades24h === null ? unknown : market.trades24h.toLocaleString("en-US")],
                ["Can it be sold?", market.honeypot === null ? unknown : market.honeypot ? "No, GoPlus's test failed" : "Yes, in GoPlus's test"],
                ["Tax when you sell", market.sellTax === null ? unknown : percent(market.sellTax)],
              ] as const).map(([k, v]) => <tr key={k}><th scope="row">{k}</th><td>{v}</td></tr>)}
            </tbody>
          </table>
          <p className="hint" style={{ marginTop: 10 }}>Data by Coingecko API and GoPlus, up to 30 minutes old.</p>
        </article>

        <Suspense fallback={<article className="card c12 muted loading" aria-live="polite">Finding who launched it. The first look at a token takes a few seconds…</article>}>
          <Proof token={token} pools={pools} known={!!known} />
        </Suspense>

        <Suspense fallback={null}><Records token={token} /></Suspense>

        <article className="card c6 in">
          <h2 className="h3">What we can&apos;t see</h2>
          <ul style={{ margin: "12px 0 0", paddingLeft: 20, listStyle: "disc", fontSize: 15 }}>
            <li>Links nobody has proven yet. No match is not the same as safe.</li>
            <li>Money moved through exchanges, bridges, contracts or other coins. Only plain BNB transfers of 0.01 BNB or more count.</li>
            <li>Who a wallet belongs to. We describe transactions, not people.</li>
          </ul>
        </article>
        <article className="card c6 in">
          <h2 className="h3">How we decide</h2>
          <p style={{ marginTop: 12, fontSize: 15 }}>
            <strong>Dead:</strong> pools under $1,000 and no trades in 24 hours, or it can&apos;t be sold. <strong>Dying:</strong> pools under $10,000, or a sell tax of 10% or more.{" "}
            <strong>Alive:</strong> neither. <strong>Drained:</strong> under 1% of what the pool once held is left. These limits are our own choice.
          </p>
          <p className="hint" style={{ marginTop: 10 }}>{live ? "Pools of proven tokens checked on BNB Chain" : "BNB Chain didn't answer, so pools of proven tokens are as saved"} {when(at)}.</p>
        </article>
      </section>
    </div>
  );
}

async function Proof({ token, pools, known }: { token: string; pools: Parameters<typeof findings>[1]; known: boolean }) {
  // Proven tokens already come with their launch transaction
  const launch = known ? null : await getLaunch(token);
  const f = findings(token, pools, launch?.from ?? null);
  // A link proven by a tip isn't in the built-in list, so don't say there are none
  const tipped = f.loop.state === "none" && !f.loop.drained && !f.repeats.length && !f.links.length && !!(await records(token))?.length;
  const repeats = f.repeats.filter((r) => !f.links.some((l) => l.other.token === r.token)); // linked ones are shown below, with their proof
  return (
    <article className={`card c12 in${f.repeats.length ? " notice" : ""}`}>
      <p className="lbl">What we can prove</p>
      <h2 className="disp h2" style={{ marginTop: 8 }}>{tipped ? "Linked to another token. See the public record below." : f.headline}</h2>
      {f.known?.outside && <p style={{ marginTop: 12 }}>{f.known.outside.text} <Tx hash={f.known.outside.hash} /></p>}

      {repeats.length > 0 && (
        <div style={{ marginTop: 18 }}>
          <h3 className="h3" style={{ fontSize: 17 }}>! The same wallet was behind {repeats.length === 1 ? "another drained token" : `${repeats.length} other drained tokens`}</h3>
          <ul className="flags" style={{ marginTop: 10 }}>{repeats.map((t) => <li key={t.token}><TokenLink t={t} /></li>)}</ul>
        </div>
      )}
      {f.steps.length > 0 && <Trail f={f} />}
      {f.links.map((l) => (
        <div key={l.other.token} style={{ marginTop: 20 }}>
          <h3 className="h3" style={{ fontSize: 17 }}>{l.how === "same-main-wallet" ? "! The same main wallet was behind another drained token" : "Linked token"}</h3>
          <div style={{ marginTop: 8 }}><TokenLink t={l.other} /></div>
          <p style={{ marginTop: 8, fontSize: 15 }}>{l.text}</p>
          <p style={{ marginTop: 6, display: "flex", flexWrap: "wrap", gap: "4px 14px" }}>{l.proof.map((h) => <Tx key={h} hash={h} />)}</p>
        </div>
      ))}
      {f.known?.credit && <p className="hint" style={{ marginTop: 16 }}>{f.known.credit.text}</p>}

      {!known && (
        <p className="hint break" style={{ marginTop: 14 }}>
          {launch ? <>Launched by <a className="mono" href={scan("address", launch.from)} target="_blank" rel="noopener noreferrer">{launch.from}</a> in <Tx hash={launch.hash} />.</>
            : launch === null ? "There's no contract at this address, so it isn't a token."
            : "We couldn't find who launched it just now, so we couldn't compare that wallet with the proven ones. Try again in a minute."}
        </p>
      )}
    </article>
  );
}

/** null = couldn't check */
const records = cache((token: string): Promise<PublicRecord[] | null> => publicRecords(token).catch((e) => { console.error("records failed", (e as Error).message.slice(0, 200)); return null; }));

async function Records({ token }: { token: string }) {
  const list = await records(token);
  if (list && !list.length) return null;
  return (
    <article className="card c12 in">
      <p className="lbl">Public record · BSC testnet</p>
      <h2 className="h3" style={{ marginTop: 8 }}>Links proven by private tips</h2>
      {!list && <p className="muted" style={{ marginTop: 10 }}>We couldn&apos;t check the public record just now.</p>}
      {list?.map((r) => {
        const known = KNOWN_TOKENS.find((k) => k.token === r.other);
        return (
          <div key={r.tipId} style={{ marginTop: 16 }}>
            <TokenLink t={known ?? { token: r.other, name: "Linked token" }} />
            <p style={{ marginTop: 8, fontSize: 15 }}>{r.how === "direct-transfer"
              ? "The wallet that created one token sent 1 BNB or more to the wallet that created the other."
              : "One main wallet paid both creators before launch, and both sent BNB back to it."}</p>
            <p style={{ marginTop: 6, display: "flex", flexWrap: "wrap", gap: "4px 14px" }}>{r.proof.map((h) => <Tx key={h} hash={h} />)}</p>
            <p className="hint" style={{ marginTop: 8 }}>
              ✓ <a href={`https://testnet.bscscan.com/tx/${r.txHash}`} target="_blank" rel="noopener noreferrer">Recorded on BSC testnet</a> · {r.paid ? "✓ Tipster paid, in test coins" : "Payout still to come"}
            </p>
          </div>
        );
      })}
    </article>
  );
}

function Trail({ f }: { f: Findings }) {
  const wallets = [["Main wallet", f.loop.mainWallet], ["Middle wallet", f.loop.middleWallet], ["Creator", f.loop.creator]] as const;
  return (
    <div style={{ marginTop: 18 }}>
      <h3 className="h3" style={{ fontSize: 17 }}>The money trail, in order</h3>
      <ol style={{ margin: "10px 0 0", paddingLeft: 22, listStyle: "decimal", display: "grid", gap: 8, fontSize: 15 }}>
        {f.steps.map((s) => <li key={s.hash}>{s.text} · <Tx hash={s.hash} /></li>)}
      </ol>
      <dl style={{ margin: "14px 0 0", fontSize: 14 }}>
        {wallets.map(([k, a]) => a && (
          <div key={k} style={{ marginTop: 4 }}><dt style={{ display: "inline", fontWeight: 600 }}>{k}: </dt>
            <dd className="break" style={{ display: "inline", margin: 0 }}><a className="mono" href={scan("address", a)} target="_blank" rel="noopener noreferrer">{a}</a></dd></div>
        ))}
      </dl>
      <p className="hint" style={{ marginTop: 10 }}>The wallet may also have received BNB from others, so the difference isn&apos;t profit.</p>
    </div>
  );
}
