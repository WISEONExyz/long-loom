"use client";

import { WalletReadyState } from "@solana/wallet-adapter-base";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal, WalletModalContext } from "@solana/wallet-adapter-react-ui";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNoir } from "./NoirProvider";
import { shortAddr } from "./WalletButton";

const NOIR_DOWNLOAD = "https://github.com/NoirWallet/noir-wallet/releases";
const shortZec = (a: string) => `${a.slice(0, 8)}…${a.slice(-4)}`;
const Dot = () => <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: "50%", background: "var(--shield)", flex: "none" }} />;

/** Takes the place of the Solana-only wallet picker, so every "Connect wallet" button opens this window. */
export function WalletsProvider({ children }: { children: React.ReactNode }) {
  const [visible, setVisible] = useState(false);
  const value = useMemo(() => ({ visible, setVisible }), [visible]);
  return <WalletModalContext.Provider value={value}>{children}<WalletsDialog /></WalletModalContext.Provider>;
}

/** Top bar: connect, or show what's connected. Either way it opens the window. */
export function WalletsButton({ compact = false }: { compact?: boolean }) {
  const { publicKey } = useWallet();
  const { address } = useNoir();
  const { setVisible } = useWalletModal();
  const label = address && publicKey ? "2 wallets" : address ? shortZec(address) : publicKey ? shortAddr(publicKey.toBase58()) : null;
  return (
    <button type="button" className="btn gold small" style={compact ? { fontSize: 13 } : undefined} aria-haspopup="dialog" onClick={() => setVisible(true)}>
      {label ? <><Dot />{label}</> : "Connect wallet"}
    </button>
  );
}

/** Connect or disconnect Noir, with the outcome said out loud. */
function useNoirActions() {
  const noir = useNoir();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run(job: () => Promise<void>) {
    setBusy(true); setError(null);
    try { await job(); return true; } catch (e) { setError(e instanceof Error ? e.message : String(e)); return false; } finally { setBusy(false); }
  }
  return { address: noir.address, busy, error, connect: () => run(noir.connect), disconnect: () => run(noir.disconnect) };
}

function WalletsDialog() {
  const ref = useRef<HTMLDialogElement>(null);
  const { visible, setVisible } = useWalletModal();
  const close = () => setVisible(false);

  useEffect(() => {
    const d = ref.current;
    if (visible && !d?.open) d?.showModal();
    if (!visible && d?.open) d.close();
  }, [visible]);

  return (
    <dialog ref={ref} className="sheet wsheet" aria-labelledby="wallets-title" onClose={close}
      onClick={(e) => { if (e.target === ref.current) close(); }}>
      <div className="card stack" style={{ gap: 20 }}>
        <div className="row between" style={{ flexWrap: "nowrap" }}>
          <h2 id="wallets-title" className="h3">Connect a wallet</h2>
          <button type="button" className="btn line small" onClick={close} aria-label="Close">✕</button>
        </div>
        {visible && <><ZcashWallets onConnected={close} /><SolanaWallets onConnected={close} /></>}
        <p className="hint">Checking a token needs no wallet, on BNB Chain or Solana.</p>
      </div>
    </dialog>
  );
}

function ZcashWallets({ onConnected }: { onConnected: () => void }) {
  const { address, busy, error, connect, disconnect } = useNoirActions();
  const [found, setFound] = useState<"looking" | "yes" | "no">("looking");

  useEffect(() => {
    let live = true;
    import("@/lib/zb/noirBridge").then((m) => m.findNoir()).then((n) => live && setFound(n.current || n.old ? "yes" : "no")).catch(() => live && setFound("no"));
    return () => { live = false; };
  }, []);

  return (
    <section className="stack" style={{ gap: 10 }} aria-labelledby="zec-wallets">
      <div><h3 id="zec-wallets" style={{ fontWeight: 700 }}>Zcash wallets</h3><p className="hint">To pay a tip&apos;s deposit in shielded ZEC. Test coins only.</p></div>
      <div className="wrow">
        <span className="wmark" aria-hidden="true">N</span>
        <span className="wname">
          <strong style={{ display: "block" }}>Noir</strong>
          <span className="hint" aria-live="polite">{address ? <span className="mono" title={address}>{shortZec(address)}</span> : found === "looking" ? "Looking for it…" : found === "yes" ? "In this browser" : "Not in this browser"}</span>
        </span>
        {address ? <button type="button" className="btn line small" disabled={busy} onClick={disconnect}>Disconnect</button>
          : found === "no" ? <a className="btn line small" href={NOIR_DOWNLOAD} target="_blank" rel="noopener noreferrer">Get Noir</a>
          : <button type="button" className="btn gold small" disabled={busy || found === "looking"} onClick={async () => { if (await connect()) onConnected(); }}>{busy ? "Approve in Noir…" : "Connect"}</button>}
      </div>
      {error && <p role="alert" className="err break">{error}</p>}
      {found === "no" && !address && <p className="hint">Noir needs Chrome on a computer: version 2.3.0 or newer, set to testnet. It&apos;s the only Zcash wallet this site can connect to for now.</p>}
    </section>
  );
}

function SolanaWallets({ onConnected }: { onConnected: () => void }) {
  const { wallets, wallet, publicKey, connecting, select, disconnect } = useWallet();
  const had = useRef(!!publicKey);
  useEffect(() => { if (publicKey && !had.current) onConnected(); had.current = !!publicKey; }, [publicKey, onConnected]);
  const here = wallets.filter((w) => w.readyState === WalletReadyState.Installed || w.readyState === WalletReadyState.Loadable);

  return (
    <section className="stack" style={{ gap: 10 }} aria-labelledby="sol-wallets">
      <div><h3 id="sol-wallets" style={{ fontWeight: 700 }}>Solana wallets</h3><p className="hint">To seal a Solana reading or sign as a witness. A signed message, never a payment.</p></div>
      {here.map(({ adapter }) => {
        const mine = publicKey && wallet?.adapter.name === adapter.name;
        const waiting = connecting && wallet?.adapter.name === adapter.name;
        return (
          <div key={adapter.name} className="wrow">
            {/* eslint-disable-next-line @next/next/no-img-element -- data: icon supplied by the wallet */}
            <img src={adapter.icon} alt="" width={36} height={36} />
            <span className="wname"><strong style={{ display: "block" }}>{adapter.name}</strong>
              <span className="hint">{mine ? <span className="mono">{shortAddr(publicKey.toBase58())}</span> : "In this browser"}</span></span>
            {mine ? <button type="button" className="btn line small" onClick={() => disconnect().catch(() => {})}>Disconnect</button>
              : <button type="button" className="btn gold small" disabled={connecting} onClick={() => select(adapter.name)}>{waiting ? "Approve in your wallet…" : "Connect"}</button>}
          </div>
        );
      })}
      {!here.length && <p className="wrow hint">No Solana wallet in this browser. Phantom, Solflare and Backpack all work. Add one, then reload this page.</p>}
    </section>
  );
}

/** The Noir card on the wallets page. */
export function NoirAccount() {
  const { address, busy, error, disconnect } = useNoirActions();
  const { setVisible } = useWalletModal();
  return (
    <section className="card c12 stack" aria-labelledby="noir-title">
      <h2 id="noir-title" className="h3">Zcash wallet</h2>
      {address ? (
        <>
          <p className="row" style={{ gap: 10 }}><Dot />Connected with Noir</p>
          <p className="mono break" style={{ fontSize: 15 }}>{address}</p>
          <div><button type="button" className="btn line small" disabled={busy} onClick={disconnect}>Disconnect</button></div>
        </>
      ) : (
        <>
          <p className="muted">Connect Noir to pay a tip&apos;s deposit in shielded ZEC. It works in Chrome on a computer, set to testnet.</p>
          <div><button type="button" className="btn gold" onClick={() => setVisible(true)}>Connect wallet</button></div>
        </>
      )}
      {error && <p role="alert" className="err break">{error}</p>}
    </section>
  );
}
