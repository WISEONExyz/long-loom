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
    return <Box><p className="text-dim">Checking today&apos;s seal…</p></Box>;
  }

  if (state.state === "sealed") {
    return (
      <Box>
        <p className="font-semibold text-gold">Sealed today at {utcTime(state.sealedAt)} UTC</p>
        <p className="text-sm text-dim">
          Today&apos;s reading of {symbol} is recorded on Solana. Its recipe is stored on-chain and can never be changed.
          {state.owner && <> Held by wallet {short(state.owner)}.</>}
        </p>
        <Link href={`/cloth/${state.asset}`} className="block w-40 overflow-hidden rounded border border-line hover:border-gold">
          <Image src={`/api/cloth/${state.asset}`} alt={`The sealed cloth for ${symbol}`} width={600} height={1000} unoptimized className="h-auto w-full" />
        </Link>
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
          <a href={state.explorer} target="_blank" rel="noopener noreferrer" className="text-gold underline underline-offset-4">
            Verify on Solana
          </a>
          <Link href={`/cloth/${state.asset}`} className="underline underline-offset-4 hover:text-gold">
            See the record
          </Link>
        </div>
      </Box>
    );
  }

  if (state.state === "in_progress" || sending) {
    return (
      <Box>
        <p className="font-semibold" aria-live="polite">Sealing…</p>
        <p className="text-sm text-dim">Writing today&apos;s reading to Solana. This usually takes a few seconds.</p>
      </Box>
    );
  }

  return (
    <Box>
      <button
        type="button"
        onClick={seal}
        className="w-full rounded-md bg-gold px-5 py-3 font-semibold text-ground hover:brightness-110 sm:w-auto"
      >
        Seal today&apos;s reading — free
      </button>
      <p className="text-sm text-dim">
        One seal per token per day, for everyone. It records today&apos;s numbers on Solana for good. We pay the fee.
      </p>
      <details className="text-sm">
        <summary className="cursor-pointer text-dim hover:text-cream">Send it to my wallet (optional)</summary>
        <label htmlFor="owner" className="mt-2 block text-dim">Your Solana wallet address</label>
        <input
          id="owner"
          value={owner}
          onChange={(e) => { setOwner(e.target.value); setError(null); }}
          placeholder="Leave empty to keep it with Long Loom"
          autoComplete="off"
          spellCheck={false}
          className="mt-1 w-full rounded-md border border-line bg-ground px-3 py-2 font-mono text-xs text-cream placeholder:text-dim/60"
        />
      </details>
      {error && <p role="alert" className="text-sm text-[#e8857e]">{error}</p>}
    </Box>
  );
}

function Box({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-col gap-3 rounded-lg border border-line bg-panel p-4">{children}</div>;
}
