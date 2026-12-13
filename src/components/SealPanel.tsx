"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { isSolanaAddress } from "@/lib/address";
import type { SealState } from "@/lib/seal"; // type only: erased at build, no server code reaches the browser

const POLL_MS = 3000;
const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;
const utcTime = (iso: string) => new Date(iso).toISOString().slice(11, 16);

async function fetchState(token: string): Promise<SealState> {
  const r = await fetch(`/api/mint?token=${encodeURIComponent(token)}`, { cache: "no-store" });
  if (!r.ok) throw new Error(`state ${r.status}`);
  return r.json();
}

export function SealPanel({ token, symbol, initial }: { token: string; symbol: string; initial: SealState | null }) {
  const [state, setState] = useState<SealState | null>(initial);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [owner, setOwner] = useState("");

  // No state from the server (it couldn't be checked): ask once on load.
  useEffect(() => {
    if (initial) return;
    fetchState(token).then(setState).catch(() => setState({ state: "open" }));
  }, [initial, token]);

  // Someone (maybe us) is sealing: check every 3 seconds until it settles.
  useEffect(() => {
    if (state?.state !== "in_progress") return;
    const id = setInterval(() => {
      fetchState(token).then(setState).catch((e) => console.error(e));
    }, POLL_MS);
    return () => clearInterval(id);
  }, [state?.state, token]);

  async function seal() {
    const to = owner.trim();
    if (to && !isSolanaAddress(to)) {
      setError("That wallet address doesn't look right. Leave it empty to keep the record with Long Loom.");
      return;
    }
    setError(null);
    setSending(true);
    try {
      const r = await fetch("/api/mint", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token, owner: to || undefined }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        setError(data.error ?? "Couldn't seal right now. Please try again.");
        return;
      }
      setState(data as SealState);
    } catch (e) {
      console.error(e);
      setError("Couldn't reach the loom. Check your connection and try again.");
    } finally {
      setSending(false);
    }
  }

  if (!state) {
    return <Box><p className="muted loading">Checking today&apos;s seal…</p></Box>;
  }

  if (state.state === "sealed") {
    return (
      <Box>
        <p className="row" style={{ gap: 10 }}><span className="pill lo stamp">✓ Sealed</span><strong>today at {utcTime(state.sealedAt)} UTC</strong></p>
        <p className="hint">
          Today&apos;s reading of {symbol} is recorded on Solana. Its recipe is stored on-chain and can never be changed.
          {state.owner && <> Held by wallet {short(state.owner)}.</>}
        </p>
        <Link href={`/cloth/${state.asset}`} style={{ display: "block", width: 140, borderRadius: 12, overflow: "hidden" }}>
          <Image src={`/api/cloth/${state.asset}`} alt={`The sealed cloth for ${symbol}`} width={600} height={1000} unoptimized style={{ width: "100%", height: "auto" }} />
        </Link>
        <div className="row" style={{ gap: 10 }}>
          <a href={state.explorer} target="_blank" rel="noopener noreferrer" className="btn line small">
            Verify on Solana
          </a>
          <Link href={`/cloth/${state.asset}`} className="btn ink small">
            See the receipt
          </Link>
        </div>
      </Box>
    );
  }

  if (state.state === "in_progress" || sending) {
    return (
      <Box>
        <p className="h3 loading" aria-live="polite">Sealing…</p>
        <p className="hint">Writing today&apos;s reading to Solana. This usually takes a few seconds.</p>
      </Box>
    );
  }

  return (
    <Box>
      <button
        type="button"
        onClick={seal}
        className="btn gold"
      >
        Seal today&apos;s reading — free
      </button>
      <p className="hint">
        One seal per token per day, for everyone. It records today&apos;s numbers on Solana for good. We pay the fee.
      </p>
      <details style={{ fontSize: 14 }}>
        <summary style={{ cursor: "pointer", minHeight: 44, display: "flex", alignItems: "center" }}>Send it to my wallet (optional)</summary>
        <label htmlFor="owner" style={{ display: "block", marginTop: 4, fontWeight: 600 }}>Your Solana wallet address</label>
        <input
          id="owner"
          value={owner}
          onChange={(e) => { setOwner(e.target.value); setError(null); }}
          placeholder="Leave empty to keep it with Long Loom"
          autoComplete="off"
          spellCheck={false}
          className="input mono" style={{ marginTop: 6 }}
        />
      </details>
      {error && <p role="alert" className="err">{error}</p>}
    </Box>
  );
}

function Box({ children }: { children: React.ReactNode }) {
  return <section aria-label="Seal" className="stack"><h2 className="h3">Seal today&apos;s reading</h2>{children}<p className="hint">Solana devnet · a seal records what the data said, not an endorsement.</p></section>;
}
