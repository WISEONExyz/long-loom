"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { useId, useState, useSyncExternalStore } from "react";
import { canScan, noopSubscribe } from "@/lib/canScan";
import { findAddress } from "@/lib/address";
import { IconArrow, IconPaste, IconScan } from "./icons";

/** The way in: paste an address, a solana: URI or a pump.fun / DexScreener / Solscan link. */
export function CheckForm({ initial = "", autoFocus = false, onDone }: { initial?: string; autoFocus?: boolean; onDone?: () => void }) {
  const router = useRouter();
  const id = useId();
  const scan = useSyncExternalStore(noopSubscribe, canScan, () => false);
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [going, setGoing] = useState(false);

  function go(text: string) {
    const address = findAddress(text);
    if (!address) {
      const name = text.trim().replace(/^\$/, "");
      if (/^[\p{L}\p{N} ._-]{1,32}$/u.test(name)) {
        // a name or ticker, not an address: show every token called that
        setError(null);
        onDone?.();
        router.push(`/copycats?name=${encodeURIComponent(name)}`);
        return;
      }
      setError(text.trim()
        ? "No Solana address in that. Paste the token's address or a pump.fun, DexScreener or Solscan link."
        : "Paste a token address first.");
      return;
    }
    setError(null);
    setGoing(true);
    onDone?.();
    router.push(`/oracle/${address}`);
  }

  async function paste() {
    try {
      const text = await navigator.clipboard.readText(); // browsers only allow this on a tap
      setValue(text);
      go(text);
    } catch {
      setError("Your browser didn't allow pasting. Long-press the box and choose Paste.");
    }
  }

  return (
    <form className="field" noValidate onSubmit={(e) => { e.preventDefault(); go(value); }}>
      <label htmlFor={id}>Token address or link</label>
      <div className="row mcol" style={{ gap: 10 }}>
        <input
          id={id}
          className="input mono"
          style={{ flex: "1 1 320px" }}
          value={value}
          onChange={(e) => { setValue(e.target.value); setError(null); }}
          placeholder="Paste an address or link, or type a name"
          autoComplete="off" autoCapitalize="off" spellCheck={false} autoFocus={autoFocus}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-err` : `${id}-hint`}
        />
        <div className="row" style={{ gap: 10, flexWrap: "nowrap" }}>
          <button type="button" className="btn line" style={{ flex: 1 }} onClick={paste} aria-label="Paste from clipboard and check">
            <IconPaste />Paste
          </button>
          {scan && <Link className="btn line" style={{ flex: 1 }} href="/scan" aria-label="Scan a QR code"><IconScan />Scan</Link>}
          <button type="submit" className="btn gold" style={{ flex: 1 }} disabled={going}>
            {going ? "Reading…" : <>Read it <IconArrow /></>}
          </button>
        </div>
      </div>
      {error ? (
        <p id={`${id}-err`} role="alert" className="err">{error}</p>
      ) : (
        <>
          <p id={`${id}-hint`} className="hint desk">
            Tip: press <span className="mono">⌘K</span> or <span className="mono">Ctrl K</span> anywhere to paste. Works with addresses,{" "}
            <span className="mono">solana:</span> links, pump.fun, DexScreener and Solscan links.
          </p>
          <p className="hint phone">Works with addresses and pump.fun, DexScreener or Solscan links.</p>
        </>
      )}
    </form>
  );
}
