import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SolanaHome } from "@/components/SolanaHome";
import { ZEC_EDITION } from "@/lib/edition";

export const metadata: Metadata = {
  title: "Check a Solana token",
  description: "Paste a Solana token. See who holds it, what happens if they sell, and what the creator can still do.",
};

/** The Solana check, moved off the home page in the BNB Chain × Zcash edition. */
export default function SolanaPage() {
  if (!ZEC_EDITION) notFound();
  return (
    <div className="stack" style={{ gap: 24 }}>
      <nav className="row" aria-label="Solana tools">
        <Link className="btn line small" href="/watch">Watch list</Link>
        <Link className="btn line small" href="/receipts">Receipts</Link>
      </nav>
      <SolanaHome />
    </div>
  );
}
