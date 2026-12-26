"use client";

import Link from "next/link";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { useEffect, useState } from "react";
import { ReceiptCard, type ReceiptCardData } from "./ReceiptCard";

type Mine = { sealed: ReceiptCardData[]; witnessed: ReceiptCardData[]; callers: { caller: string; count: number }[] };
const TABS = [
  { id: "sealed", label: "Sealed by me" },
  { id: "witnessed", label: "Witnessed by me" },
  { id: "callers", label: "Callers you've sealed" },
] as const;

/** The connected wallet's receipts. Nothing is stored about you: these are filters over public, on-chain seals. */
export function MyReceipts() {
  const { publicKey } = useWallet();
  const { setVisible } = useWalletModal();
  const wallet = publicKey?.toBase58() ?? null;
  const [data, setData] = useState<{ wallet: string; mine: Mine | null; error: string | null } | null>(null);
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("sealed");

  useEffect(() => {
    if (!wallet) return;
    let live = true;
    fetch(`/api/receipts?wallet=${wallet}`, { cache: "no-store" })
      .then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error); return j as Mine; })
      .then((mine) => live && setData({ wallet, mine, error: null }))
      .catch((e: Error) => live && setData({ wallet, mine: null, error: e.message || "Couldn't load your receipts." }));
    return () => { live = false; };
  }, [wallet]);

  if (!wallet) {
    return (
      <div className="card row between" style={{ gap: 16 }}>
        <p className="muted" style={{ flex: "1 1 320px" }}>Connect your wallet to see the readings you sealed and witnessed. Long Loom only ever asks your wallet to sign messages.</p>
        <button type="button" className="btn ink" onClick={() => setVisible(true)}>Connect wallet</button>
      </div>
    );
  }

  const current = data?.wallet === wallet ? data : null;
  const mine = current?.mine;
  return (
    <section className="card stack" aria-label="Your receipts">
      <div role="tablist" aria-label="Your receipts" className="row" style={{ gap: 6 }}>
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={`btn small ${tab === t.id ? "ink" : "line"}`} onClick={() => setTab(t.id)}>
            {t.label}{mine && <span style={{ opacity: 0.75 }}> · {t.id === "sealed" ? mine.sealed.length : t.id === "witnessed" ? mine.witnessed.length : mine.callers.length}</span>}
          </button>
        ))}
      </div>
      <div role="tabpanel">
        {!current && <p className="muted loading">Loading your receipts…</p>}
        {current?.error && <p role="alert" className="err">{current.error}</p>}
        {mine && tab !== "callers" && (
          (tab === "sealed" ? mine.sealed : mine.witnessed).length === 0
            ? <p className="muted">{tab === "sealed" ? "You haven't sealed a reading yet. Check a token and press Seal." : "You haven't witnessed a receipt yet. Open one and press Sign as witness."}</p>
            : <div className="grid">{(tab === "sealed" ? mine.sealed : mine.witnessed).map((r) => <div key={r.asset} className="c6"><ReceiptCard r={r} /></div>)}</div>
        )}
        {mine && tab === "callers" && (
          mine.callers.length === 0
            ? <p className="muted">When you seal a reading with a caller&apos;s handle, they show up here.</p>
            : <ul className="flags">{mine.callers.map((c) => <li key={c.caller}><span className="ic" aria-hidden="true" style={{ background: "var(--sand)" }}>@</span><span><Link href={`/caller/${c.caller}`}><strong>@{c.caller}</strong></Link> · {c.count} sealed</span></li>)}</ul>
        )}
      </div>
    </section>
  );
}
