import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Instrument_Sans, Inter, JetBrains_Mono } from "next/font/google";
import { BottomTabs, TopBar } from "@/components/Nav";
import { PastePalette } from "@/components/PastePalette";
import { ServiceWorker } from "@/components/Pwa";
import { WalletProvider } from "@/components/WalletProvider";
import { ZEC_EDITION } from "@/lib/edition";
import "./globals.css";

const bricolage = Bricolage_Grotesque({ subsets: ["latin"], weight: ["600", "800"], variable: "--font-bricolage" });
const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
// Only the BNB Chain × Zcash edition uses this one, so the Solana site doesn't preload it
const instrument = Instrument_Sans({ subsets: ["latin"], variable: "--font-instrument", preload: false });
const mono = JetBrains_Mono({ subsets: ["latin"], weight: ["500"], variable: "--font-jetbrains" });

const SHARE_IMAGE = ZEC_EDITION
  ? { url: "/og/dead-threads.png", width: 1200, height: 630, alt: "Dead Threads: see a rug coming, prove it privately, get paid in shielded ZEC" }
  : { url: "/og/long-loom.png", width: 1200, height: 630, alt: "Long Loom: check a Solana token before the group chat does" };

export const metadata: Metadata = {
  openGraph: { images: [SHARE_IMAGE] },
  twitter: { card: "summary_large_image", images: [SHARE_IMAGE.url] },
  metadataBase: new URL(process.env.SITE_URL || "http://localhost:3000"),
  title: { default: ZEC_EDITION ? "Dead Threads by Long Loom: BNB Chain checks, private ZEC tips" : "Long Loom — check before you ape", template: "%s · Long Loom" },
  description: ZEC_EDITION
    ? "Paste a BNB Chain token. See whether its pool is dead and any money trail we can prove behind it. Prove a link privately and get paid in shielded ZEC. Test coins for now."
    : "Paste a Solana token. Get a plain verdict — who holds it, what happens if they sell, what the creator can still do — woven into a Kente cloth you can seal on Solana. Data by Coingecko API.",
  applicationName: "Long Loom",
  appleWebApp: { capable: true, title: "Long Loom", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = { themeColor: ZEC_EDITION ? "#D1D1DF" : "#FFF5E1" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" data-edition={ZEC_EDITION ? "zec" : undefined} className={ZEC_EDITION ? `${instrument.variable} ${mono.variable}` : `${bricolage.variable} ${inter.variable} ${mono.variable}`}>
      <body>
        <WalletProvider>
        <div className="ll">
          <TopBar />
          <main className="wrap">{children}</main>
          <footer className="foot">
            <span>
              Data by <a href="https://www.coingecko.com/en/api">Coingecko API</a> · readings are risk estimates, not advice
            </span>
            <span>{ZEC_EDITION ? "Token data from BNB Chain. Tips paid in shielded ZEC, on testnet for now" : "Recipes live on Solana"}</span>
          </footer>
          <BottomTabs />
        </div>
        <PastePalette />
        <ServiceWorker />
        </WalletProvider>
      </body>
    </html>
  );
}
