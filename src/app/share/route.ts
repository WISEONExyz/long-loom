import { findAddress } from "@/lib/address";
import { SOLANA_HOME, ZEC_EDITION } from "@/lib/edition";
import { findBnbAddress } from "@/lib/zb/address";

// PWA share target: Android's share sheet opens /share?text=…&url=…&title=…
// The first Solana address (raw, solana: URI, pump.fun/DexScreener/Solscan link) goes to its verdict;
// anything else lands on Home with the text in the search box.
export function GET(req: Request) {
  const u = new URL(req.url);
  const parts = ["url", "text", "title"].map((k) => u.searchParams.get(k) ?? "").filter(Boolean);
  const candidates = [...parts, ...parts.join(" ").split(/\s+/)]; // whole fields first, then each word
  const bnb = ZEC_EDITION ? findBnbAddress(parts.join(" ")) : null;
  if (bnb) return Response.redirect(new URL(`/bnb/${bnb}`, u), 303);
  for (const c of candidates) {
    const address = findAddress(c);
    if (address) return Response.redirect(new URL(`/oracle/${address}`, u), 303);
  }
  const q = parts.join(" ").trim().slice(0, 200);
  return Response.redirect(new URL(q ? `${SOLANA_HOME}?q=${encodeURIComponent(q)}` : "/", u), 303);
}
