"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import bs58 from "bs58";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { SealState } from "@/lib/seal"; // type only: erased at build, no server code reaches the browser
import { IconArrow, IconPen } from "./icons";
import { shortAddr } from "./WalletButton";

const POLL_MS = 3000;
const OPEN_EVENT = "longloom:seal";
const KENTE = ["#E3A916", "#B3261E", "#151312", "#1D7A3E", "#E3A916", "#1E4A93", "#B3261E"];
const utcTime = (iso: string) => new Date(iso).toISOString().slice(11, 16);
const dayStamp = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).toUpperCase();

/** The verdict card's "Seal today's reading" button opens the sheet through this. */
export function SealButton() {
  return (
    <button type="button" className="btn gold" onClick={() => window.dispatchEvent(new Event(OPEN_EVENT))}>
      <IconPen />Seal today&apos;s reading
    </button>
  );
}

async function fetchState(token: string): Promise<SealState> {
  const r = await fetch(`/api/mint?token=${encodeURIComponent(token)}`, { cache: "no-store" });
  if (!r.ok) throw new Error(`state ${r.status}`);
  return r.json();
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const r = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error ?? "Couldn't reach the loom. Please try again.");
  return data as T;
}

type Phase = "idle" | "preparing" | "signing" | "weaving" | "sealed";

export function SealPanel({ token, symbol, initial }: { token: string; symbol: string; initial: SealState | null }) {
  const [state, setState] = useState<SealState | null>(initial);
  const sheet = useRef<HTMLDialogElement>(null);

  // No state from the server (it couldn't be checked): ask once on load.
  useEffect(() => {
    if (initial) return;
    fetchState(token).then(setState).catch(() => setState({ state: "open" }));
  }, [initial, token]);

  // Someone (maybe us) is sealing: check every 3 seconds until it settles.
  useEffect(() => {
    if (state?.state !== "in_progress") return;
    const id = setInterval(() => fetchState(token).then(setState).catch(console.error), POLL_MS);
    return () => clearInterval(id);
  }, [state?.state, token]);

  // The verdict card's button opens the sheet; if it's already sealed, show the panel instead.
  useEffect(() => {
    const open = () => {
      if (state?.state === "open") sheet.current?.showModal();
      else document.getElementById("seal")?.scrollIntoView({ behavior: "smooth", block: "center" });
    };
    window.addEventListener(OPEN_EVENT, open);
    return () => window.removeEventListener(OPEN_EVENT, open);
  }, [state?.state]);

  let body: React.ReactNode;
  if (!state) body = <p className="muted loading">Checking today&apos;s seal…</p>;
  else if (state.state === "sealed") {
    body = (
      <>
        <p className="row" style={{ gap: 10 }}>
          <span className="pill lo">✓ Sealed</span>
          <strong>today at {utcTime(state.sealedAt)} UTC</strong>
        </p>
        <p className="hint">
          {state.sealer ? <>Signed by {shortAddr(state.sealer)}</> : "Sealed by Long Loom"}
          {state.caller && <> · caller @{state.caller} (added by the person who sealed this)</>}. Missed it? Sign the receipt as a witness.
        </p>
        <div className="row" style={{ gap: 10 }}>
          <Link href={`/cloth/${state.asset}`} className="btn ink small">See the receipt <IconArrow /></Link>
          <a href={state.explorer} target="_blank" rel="noopener noreferrer" className="btn line small">Verify on Solana</a>
        </div>
      </>
    );
  } else if (state.state === "in_progress") {
    body = <p className="muted loading" aria-live="polite">Someone is sealing this right now…</p>;
  } else {
    body = (
      <>
        <p className="muted" style={{ fontSize: 15 }}>
          Sign with your wallet to keep today&apos;s numbers on Solana, with who called it. One seal per token per day, for
          everyone. No SOL needed.
        </p>
        <button type="button" className="btn gold" onClick={() => sheet.current?.showModal()}><IconPen />Seal today&apos;s reading</button>
      </>
    );
  }

  return (
    <section aria-labelledby="seal-title" className="stack">
      <h2 id="seal-title" className="h3">Seal today&apos;s reading</h2>
      {body}
      <p className="hint">Solana devnet · a seal records what the data said, not an endorsement.</p>
      <dialog ref={sheet} className="sheet" aria-labelledby="sheet-title"
        onClick={(e) => { if (e.target === sheet.current) sheet.current.close(); }}>
        <SealSheet token={token} symbol={symbol} onSealed={setState}
          onClose={() => sheet.current?.close()}
          onReopen={() => { if (!sheet.current?.open) sheet.current?.showModal(); }} />
      </dialog>
    </section>
  );
}

function SealSheet({ token, symbol, onClose, onReopen, onSealed }: { token: string; symbol: string; onClose: () => void; onReopen: () => void; onSealed: (s: SealState) => void }) {
  const { publicKey, signMessage, connected } = useWallet();
  const { setVisible } = useWalletModal();
  const [caller, setCaller] = useState("");
  const [link, setLink] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [sealed, setSealed] = useState<Extract<SealState, { state: "sealed" }> | null>(null);
  const wantSign = useRef(false);

  async function seal() {
    setError(null);
    if (!publicKey) {
      // The sheet is a modal <dialog> (browser top layer): the wallet picker would open behind it, unclickable.
      // Close the sheet, show the picker, and reopen the sheet once the wallet connects.
      wantSign.current = true;
      onClose();
      setVisible(true);
      return;
    }
    if (!signMessage) { setError("This wallet can't sign messages. Try Phantom, Solflare or Backpack."); return; }
    try {
      setPhase("preparing");
      const prep = await post<{ claimId?: string; message?: string; alreadySealed?: { asset: string }; inProgress?: boolean }>(
        "/api/seal/prepare", { token, sealer: publicKey.toBase58(), caller, callerLink: link });
      if (prep.alreadySealed || prep.inProgress) {
        onSealed(await fetchState(token));
        setError("Someone sealed this a moment ago. Open the receipt to sign it as a witness.");
        setPhase("idle");
        return;
      }
      if (!prep.message?.startsWith("Long Loom seal\n")) throw new Error("Unexpected message from the server.");
      setPhase("signing");
      const sig = await signMessage(new TextEncoder().encode(prep.message));
      setPhase("weaving");
      const res = await post<SealState & { receiptUrl?: string }>("/api/seal/submit", { claimId: prep.claimId, signature: bs58.encode(sig) });
      onSealed(res);
      if (res.state === "sealed") {
        setSealed(res);
        setPhase("sealed");
        if (!matchMedia("(prefers-reduced-motion: reduce)").matches && "vibrate" in navigator) navigator.vibrate([30, 40, 80]);
      } else {
        setPhase("idle");
        setError("Sent to Solana; confirmation is slow. This page will update by itself.");
      }
    } catch (e) {
      const msg = (e as Error).message ?? "";
      setPhase("idle");
      setError(/reject|declin|cancel/i.test(msg) ? "You didn't sign, so nothing was sealed." : msg || "Couldn't seal right now.");
    }
  }

  // Connected from the wallet picker after pressing Sign: carry on.
  useEffect(() => {
    if (!wantSign.current || !connected) return;
    wantSign.current = false;
    onReopen();
    const t = setTimeout(() => void seal(), 0); // after the wallet picker closes
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once when the wallet connects
  }, [connected]);

  const busy = phase !== "idle" && phase !== "sealed";
  return (
    <div className="card" style={{ padding: 24 }}>
      <div className="row between">
        <h2 id="sheet-title" className="h3">Seal {symbol}&apos;s reading</h2>
        <button type="button" className="btn line small" onClick={onClose} aria-label="Close" disabled={busy}>✕</button>
      </div>

      {(phase === "idle" || phase === "preparing" || phase === "signing") && (
        <form onSubmit={(e) => { e.preventDefault(); void seal(); }}>
          <p className="muted" style={{ marginTop: 14, fontSize: 15 }}>
            The cloth recipe, verdict and data time go on Solana for good. One seal per token per day: if someone beats you
            to it, you can sign theirs as a witness.
          </p>
          <div className="stack" style={{ marginTop: 16, gap: 14 }}>
            <div className="field">
              <label htmlFor="caller">Who called it? <span className="hint" style={{ fontWeight: 400 }}>(optional)</span></label>
              <input id="caller" className="input" placeholder="@handle" value={caller} maxLength={16} autoComplete="off"
                onChange={(e) => setCaller(e.target.value)} disabled={busy} />
            </div>
            <div className="field">
              <label htmlFor="post">Link to the post <span className="hint" style={{ fontWeight: 400 }}>(optional, X or Telegram)</span></label>
              <input id="post" className="input" placeholder="https://x.com/…/status/…" value={link} maxLength={200} inputMode="url" autoComplete="off"
                onChange={(e) => setLink(e.target.value)} disabled={busy} aria-describedby="post-hint" />
              <span id="post-hint" className="hint">Only x.com, twitter.com and t.me post links. Shown as added by you.</span>
            </div>
          </div>
          <p style={{ marginTop: 16, padding: "12px 14px", borderRadius: 14, background: "var(--inset)", fontSize: 14 }}>
            {publicKey ? <>Your wallet <strong>{shortAddr(publicKey.toBase58())}</strong> signs</> : "Your wallet signs"} a plain-text message
            starting “Long Loom seal”, not a payment. Long Loom never asks for transactions or approvals, and pays the fee. <strong>Solana devnet.</strong>
          </p>
          {error && <p role="alert" className="err" style={{ marginTop: 12 }}>{error}</p>}
          <button type="submit" className="btn gold" disabled={busy} style={{ width: "100%", marginTop: 16, minHeight: 54, fontSize: 16 }}>
            <IconPen />
            {phase === "preparing" ? "Freezing today's numbers…" : phase === "signing" ? "Check your wallet…" : publicKey ? "Sign with your wallet" : "Connect wallet and sign"}
          </button>
        </form>
      )}

      {phase === "weaving" && (
        <div role="status">
          <div aria-hidden="true" style={{ display: "flex", gap: 6, height: 180, marginTop: 18, padding: "0 20px" }}>
            {KENTE.map((c, i) => <div key={i} className="strip" style={{ flex: 1, borderRadius: 6, background: c, animationDelay: `${i * 90}ms` }} />)}
          </div>
          <p className="disp" style={{ marginTop: 16, fontSize: 24, textAlign: "center" }}>Weaving onto Solana…</p>
          <p className="hint" style={{ textAlign: "center", marginTop: 4 }}>Signature received · minting on devnet</p>
        </div>
      )}

      {phase === "sealed" && sealed && (
        <div role="status">
          <div style={{ display: "grid", placeItems: "center", height: 200 }}>
            <div className="stamp disp" style={{ fontSize: 34, color: "#B3261E", border: "4px solid #B3261E", borderRadius: 14, padding: "10px 22px" }}>
              SEALED · {dayStamp(sealed.sealedAt)}
            </div>
          </div>
          <p style={{ textAlign: "center", fontSize: 15 }}>{symbol}&apos;s reading is on Solana devnet.</p>
          <div className="row mcol" style={{ marginTop: 16, gap: 10, justifyContent: "center" }}>
            <Link className="btn gold" href={`/cloth/${sealed.asset}`}>View the receipt <IconArrow /></Link>
            <a className="btn line" href={sealed.explorer} target="_blank" rel="noopener noreferrer">Verify on Solana</a>
          </div>
        </div>
      )}
    </div>
  );
}
