"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { useId, useState, useSyncExternalStore } from "react";
import { canScan, noopSubscribe } from "@/lib/canScan";
import { CHAIN, CHAINS, findToken, oraclePath, type Chain } from "@/lib/chains";
import { IconArrow, IconPaste, IconScan } from "./icons";

/**
 * The way in: paste an address, a solana: URI or a pump.fun / DexScreener / Solscan / BaseScan link.
 * The address's shape picks the chain (0x… is Base); the switch only decides where a typed name is searched.
 */
export function CheckForm({ initial = "", autoFocus = false, onDone, defaultChain = "solana" }: { initial?: string; autoFocus?: boolean; onDone?: () => void; defaultChain?: Chain }) {
  const router = useRouter();
  const id = useId();
  const scan = useSyncExternalStore(noopSubscribe, canScan, () => false);
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [going, setGoing] = useState(false);
  const [chain, setChain] = useState<Chain>(defaultChain);

  function go(text: string) {
    const found = findToken(text);
    if (!found) {
      const name = text.trim().replace(/^\$/, "");
      if (/^[\p{L}\p{N} ._-]{1,32}$/u.test(name)) {
        // a name or ticker, not an address: show every token called that on the chosen chain
        setError(null);
        onDone?.();
        router.push(`/copycats?name=${encodeURIComponent(name)}${chain === "solana" ? "" : `&chain=${chain}`}`);
        return;
      }
      setError(text.trim()
        ? "No token address in that. Paste the token's address, or a link from pump.fun, DexScreener, Solscan or BaseScan."
        : "Paste a token address first.");
      return;
    }
    setChain(found.chain);
    setError(null);
    setGoing(true);
    onDone?.();
    router.push(oraclePath(found.chain, found.address));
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
      <div className="row between" style={{ gap: 10 }}>
        <label htmlFor={id}>Token address or link</label>
        <fieldset className="chainswitch">
          <legend className="sr-only">Chain</legend>
          {CHAINS.map((c) => (
            <label key={c}>
              <input type="radio" name={`${id}-chain`} value={c} checked={chain === c} onChange={() => setChain(c)} />
              <span>{CHAIN[c].name}</span>
            </label>
          ))}
        </fieldset>
      </div>
      <div className="row mcol" style={{ gap: 10 }}>
        <input
          id={id}
          className="input mono"
          style={{ flex: "1 1 320px" }}
          value={value}
          onChange={(e) => { setValue(e.target.value); setError(null); }}
          placeholder={`Paste an address or link, or type a name to search ${CHAIN[chain].name}`}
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
            Tip: press <span className="mono">⌘K</span> or <span className="mono">Ctrl K</span> anywhere to paste. Works with Solana and Base addresses,{" "}
            <span className="mono">solana:</span> links, pump.fun, DexScreener, Solscan and BaseScan links.
          </p>
          <p className="hint phone">Works with Solana and Base addresses and pump.fun, DexScreener, Solscan or BaseScan links.</p>
        </>
      )}
    </form>
  );
}
