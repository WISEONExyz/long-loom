import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Long Loom",
  description: "Any Solana token, woven into a Kente cloth with a proverb that reads its holders, price and mood. Data by Coingecko API.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <div className="flex-1">{children}</div>
        <footer className="mx-auto w-full max-w-5xl px-4 py-6 text-sm text-dim flex flex-wrap justify-between gap-2">
          <span>
            Data by{" "}
            <Link href="https://www.coingecko.com/en/api" className="underline">
              Coingecko API
            </Link>{" "}
            · readings are risk estimates, not advice
          </span>
          <span>Recipes live on Solana</span>
        </footer>
      </body>
    </html>
  );
}
