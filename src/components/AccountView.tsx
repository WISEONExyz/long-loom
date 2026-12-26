"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import Link from "next/link";
import { useEffect, useState } from "react";
import { APP_NAME, ZEC_EDITION } from "@/lib/edition";
import { InstallCard } from "./Pwa";
import { NoirAccount } from "./WalletsDialog";

const OK = <span className="ic" aria-hidden="true" style={{ background: "#1D7A3E", color: "#fff" }}>✓</span>;

export function AccountView() {
  const { publicKey, wallet, disconnect } = useWallet();
  const { setVisible } = useWalletModal();
  const addr = publicKey?.toBase58() ?? null;
  const [counts, setCounts] = useState<{ addr: string; sealed: number; witnessed: number } | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!addr) return;
    let live = true;
    fetch(`/api/receipts?wallet=${addr}`, { cache: "no-store" }).then((r) => r.json())
      .then((j) => live && j.sealed && setCounts({ addr, sealed: j.sealed.length, witnessed: j.witnessed.length }))
      .catch(() => {});
    return () => { live = false; };
  }, [addr]);

  return (
    <div className="grid">
      {ZEC_EDITION && <NoirAccount />}
      <section className="card c7 stack" aria-labelledby="wallet-title">
        <h2 id="wallet-title" className="h3">{ZEC_EDITION ? "Solana wallet" : "Wallet"}</h2>
        {addr ? (
          <>
            <p className="row" style={{ gap: 10 }}>
              <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: "50%", background: "#3FBF6B" }} />
              <span>Connected{wallet ? ` with ${wallet.adapter.name}` : ""}</span>
            </p>
            <p className="mono break" style={{ fontSize: 15 }}>{addr}</p>
            <div className="row" style={{ gap: 10 }}>
              <button type="button" className="btn line small" onClick={async () => { await navigator.clipboard.writeText(addr); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>
                {copied ? "Copied" : "Copy address"}
              </button>
              <button type="button" className="btn line small" onClick={() => disconnect()}>Disconnect</button>
            </div>
            {counts?.addr === addr && (
              <p style={{ fontSize: 15 }}>
                <strong>{counts.sealed}</strong> sealed · <strong>{counts.witnessed}</strong> witnessed · <Link href="/receipts">See your receipts</Link>
              </p>
            )}
          </>
        ) : (
          <>
            <p className="muted">Connect a wallet to seal readings and sign as a witness. Phantom, Solflare and Backpack work; on Android, your mobile wallet app too.</p>
            <div><button type="button" className="btn ink" onClick={() => setVisible(true)}>Connect wallet</button></div>
          </>
        )}
      </section>

      <section className="card c5 stack" aria-labelledby="safe-title">
        <h2 id="safe-title" className="h3">What {APP_NAME} asks your wallet</h2>
        <ul className="flags">
          <li><span className="ic" aria-hidden="true" style={{ background: "#1D7A3E", color: "#fff" }}>✓</span><span>To sign plain-text messages that start <strong>“Long Loom seal”</strong> or <strong>“Long Loom witness”</strong>{ZEC_EDITION && ", in your Solana wallet"}.</span></li>
          {ZEC_EDITION && <li>{OK}<span>To pay a <strong>0.01 TAZ</strong> test deposit in Noir, only when you send a tip.</span></li>}
          <li><span className="ic" aria-hidden="true" style={{ background: "#B3261E", color: "#fff" }}>✕</span><span>{ZEC_EDITION ? "Never anything else: no other payment, no transaction and no token approval." : "Never a transaction, a payment or a token approval."} If a site calling itself {APP_NAME} asks for one, it isn&apos;t us.</span></li>
          <li><span className="ic" aria-hidden="true" style={{ background: "var(--sand)" }}>◎</span><span>Seals are minted on <strong>Solana devnet</strong>. Long Loom pays the fee.</span></li>
        </ul>
      </section>

      <section className="card c12 stack" aria-labelledby="alerts-title">
        <h2 id="alerts-title" className="h3">Alerts</h2>
        <p className="muted">Browser and Telegram alerts are set up from <Link href="/watch">Watch</Link>. No wallet needed.</p>
      </section>
      <div className="c12"><InstallCard compact /></div>
    </div>
  );
}
