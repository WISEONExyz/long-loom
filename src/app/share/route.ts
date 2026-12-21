import { findToken, oraclePath } from "@/lib/chains";

// PWA share target: Android's share sheet opens /share?text=…&url=…&title=…
// The first Solana or Base address (raw, solana: URI, pump.fun/DexScreener/Solscan/BaseScan link) goes to its verdict;
// anything else lands on Home with the text in the search box.
export function GET(req: Request) {
  const u = new URL(req.url);
  const parts = ["url", "text", "title"].map((k) => u.searchParams.get(k) ?? "").filter(Boolean);
  const candidates = [...parts, ...parts.join(" ").split(/\s+/)]; // whole fields first, then each word
  for (const c of candidates) {
    const found = findToken(c);
    if (found) return Response.redirect(new URL(oraclePath(found.chain, found.address), u), 303);
  }
  const q = parts.join(" ").trim().slice(0, 200);
  return Response.redirect(new URL(q ? `/?q=${encodeURIComponent(q)}` : "/", u), 303);
}
