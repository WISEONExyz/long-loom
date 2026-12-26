"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import bs58 from "bs58";
import { useEffect, useState } from "react";
import { witnessMessage } from "@/lib/messages";
import { IconPen } from "./icons";
import { shortAddr } from "./WalletButton";

type W = { count: number; recent: { wallet: string; at: string }[] };
const DOTS = ["#1E4A93", "#1D7A3E", "#B3261E", "#E3A916", "var(--ink)"];
const hhmm = (iso: string) => new Date(iso).toISOString().slice(11, 16);

/** Count + recent witnesses, and "Sign as witness" (a free message signature, one per wallet). */
export function WitnessPanel({ asset, sealer, initial }: { asset: string; sealer: string | null; initial: W | null }) {
  const { publicKey, signMessage } = useWallet();
  const { setVisible } = useWalletModal();
  const [w, setW] = useState<W | null>(initial);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (initial) return;
    fetch(`/api/witness?asset=${asset}`).then((r) => r.json()).then((j) => j.count != null && setW(j)).catch(() => {});
  }, [asset, initial]);

  const me = publicKey?.toBase58();
  const already = !!me && !!w?.recent.some((x) => x.wallet === me);
  const isSealer = !!me && me === sealer;

  async function sign() {
    setMsg(null);
    if (!publicKey) { setVisible(true); return; }
    if (!signMessage) { setMsg({ ok: false, text: "This wallet can't sign messages. Try Phantom, Solflare or Backpack." }); return; }
    setBusy(true);
    try {
      const nonce = bs58.encode(crypto.getRandomValues(new Uint8Array(8)));
      const sig = await signMessage(new TextEncoder().encode(witnessMessage(asset, nonce)));
      const r = await fetch("/api/witness", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ asset, wallet: publicKey.toBase58(), signature: bs58.encode(sig), nonce }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? "Couldn't add your signature.");
      setW(j);
      setMsg({ ok: true, text: "Signed. You're a witness to this reading." });
    } catch (e) {
      const t = (e as Error).message ?? "";
      setMsg({ ok: false, text: /reject|declin|cancel/i.test(t) ? "You didn't sign, so nothing was added." : t });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="w-title">
      <div className="row between">
        <h2 id="w-title" className="h3">Witnesses</h2>
        <span className="pill un">{w ? `${w.count} signed` : "…"}</span>
      </div>
      <p style={{ marginTop: 10, fontSize: 15 }}>
        Saw this reading too? Sign as a witness. It&apos;s a free message signature starting “Long Loom witness”, one per wallet. A count of signatures, not a trust score.
      </p>
      {w && w.recent.length > 0 && (
        <ul style={{ listStyle: "none", margin: "14px 0 0", padding: 0, display: "flex", flexDirection: "column", gap: 8 }}>
          {w.recent.map((x, i) => (
            <li key={x.wallet} className="row mono" style={{ gap: 10 }}>
              <span aria-hidden="true" style={{ width: 28, height: 28, borderRadius: "50%", background: DOTS[i % DOTS.length] }} />
              {shortAddr(x.wallet)} <span className="hint" style={{ fontFamily: "var(--font-inter)" }}>· {hhmm(x.at)} UTC</span>
            </li>
          ))}
        </ul>
      )}
      {msg && <p role={msg.ok ? "status" : "alert"} className={msg.ok ? "" : "err"} style={{ marginTop: 12, fontWeight: 600 }}>{msg.text}</p>}
      {isSealer ? (
        <p className="hint" style={{ marginTop: 14 }}>You sealed this one. Share it so others can witness it.</p>
      ) : already ? (
        <p className="hint" style={{ marginTop: 14 }}>✓ Your wallet is a witness.</p>
      ) : (
        <button type="button" className="btn gold mfull" style={{ marginTop: 16 }} onClick={sign} disabled={busy}>
          <IconPen />{busy ? "Check your wallet…" : publicKey ? "Sign as witness" : "Connect wallet to witness"}
        </button>
      )}
    </section>
  );
}
