"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";

export const shortAddr = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

/** Top-bar wallet button: connect, or show the connected wallet with a disconnect option. */
export function WalletButton({ compact = false }: { compact?: boolean }) {
  const { publicKey, disconnect, connecting } = useWallet();
  const { setVisible } = useWalletModal();

  if (!publicKey) {
    return (
      <button type="button" className="btn ink small" style={compact ? { fontSize: 13 } : undefined} onClick={() => setVisible(true)} disabled={connecting}>
        {connecting ? "Connecting…" : "Connect wallet"}
      </button>
    );
  }
  return (
    <details style={{ position: "relative" }}>
      <summary className="btn ink small" style={{ listStyle: "none", ...(compact ? { fontSize: 13 } : {}) }} aria-label={`Wallet ${publicKey.toBase58()}`}>
        <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: "50%", background: "#3FBF6B" }} />
        {shortAddr(publicKey.toBase58())}
      </summary>
      <div className="card" style={{ position: "absolute", right: 0, top: 52, padding: 8, zIndex: 30, minWidth: 180 }}>
        <button type="button" className="btn line small" style={{ width: "100%" }} onClick={() => disconnect()}>Disconnect</button>
      </div>
    </details>
  );
}
