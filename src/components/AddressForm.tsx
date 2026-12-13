"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { findAddress } from "@/lib/address";

export function AddressForm() {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [going, setGoing] = useState(false);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const address = findAddress(value);
    if (!address) {
      setError("That doesn't look like a Solana token address.");
      return;
    }
    setError(null);
    setGoing(true);
    router.push(`/oracle/${address}`);
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2" noValidate>
      <label htmlFor="token" className="text-sm text-dim">
        Paste a Solana token address
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id="token"
          name="token"
          value={value}
          onChange={(e) => { setValue(e.target.value); setError(null); }}
          placeholder="e.g. DKu9kykSfbN5LBfFXtNNDPaX35o4Fv6vJ9FKk7pZpump"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "token-error" : undefined}
          className="min-w-0 flex-1 rounded-md border border-line bg-panel px-4 py-3 font-mono text-sm text-cream placeholder:text-dim/60"
        />
        <button
          type="submit"
          disabled={going}
          className="rounded-md bg-gold px-5 py-3 font-semibold text-ground hover:brightness-110 disabled:opacity-60"
        >
          {going ? "Weaving…" : "Read it"}
        </button>
      </div>
      {error && <p id="token-error" role="alert" className="text-sm text-[#e8857e]">{error}</p>}
    </form>
  );
}
