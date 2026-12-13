"use client";

import { useSearchParams } from "next/navigation";
import { CheckForm } from "./CheckForm";

/** Home's search box, prefilled from ?q= (what was shared to the app when it had no address). */
export function HomeCheck() {
  const q = useSearchParams().get("q") ?? "";
  return (
    <>
      {q && <p className="hint" style={{ marginBottom: 8 }}>We couldn&apos;t find a token address in what you shared. Check it below or paste the address.</p>}
      <CheckForm key={q} initial={q} />
    </>
  );
}
