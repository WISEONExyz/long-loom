import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kente Oracle",
  description: "Any Solana token, woven into a Kente cloth with a proverb that reads its holders, price and mood. Data by Coingecko API.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
