"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { IconArrow } from "@/components/icons";
import { isSolanaAddress } from "@/lib/address";
import { ZEC_EDITION } from "@/lib/edition";
import { findBnbAddress } from "@/lib/zb/address";

export function BnbForm({ initial = "", autoFocus = false, onDone }: { initial?: string; autoFocus?: boolean; onDone?: () => void }) {
  const router = useRouter();
  const id = useId();
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [going, start] = useTransition();

  function go() {
    const address = findBnbAddress(value);
    if (!address && ZEC_EDITION && isSolanaAddress(value.trim())) {
      onDone?.();
      return start(() => router.push(`/oracle/${value.trim()}`));
    }
    if (!address) return setError(value.trim() ? "No BNB Chain address in that. It starts with 0x and has 40 more characters." : "Paste a token address first.");
    onDone?.();
    start(() => router.push(`/bnb/${address}`));
  }

  return (
    <form className="field" noValidate onSubmit={(e) => { e.preventDefault(); go(); }}>
      <label htmlFor={id}>BNB Chain token address or BscScan link</label>
      <input id={id} className="input mono" value={value} placeholder="0x…" autoFocus={autoFocus} autoComplete="off" spellCheck={false}
        aria-invalid={!!error} aria-describedby={error ? `${id}-err` : undefined}
        onChange={(e) => { setValue(e.target.value); setError(null); }} />
      {error && <p id={`${id}-err`} className="err" role="alert">{error}</p>}
      <button type="submit" className="btn gold" disabled={going} style={{ marginTop: 4 }}>{going ? "Checking…" : <>Check it <IconArrow /></>}</button>
    </form>
  );
}
