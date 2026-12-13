import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Inter, JetBrains_Mono } from "next/font/google";
import { BottomTabs, TopBar } from "@/components/Nav";
import { PastePalette } from "@/components/PastePalette";
import { ServiceWorker } from "@/components/Pwa";
import { WalletProvider } from "@/components/WalletProvider";
import "./globals.css";

const bricolage = Bricolage_Grotesque({ subsets: ["latin"], weight: ["600", "800"], variable: "--font-bricolage" });
const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const mono = JetBrains_Mono({ subsets: ["latin"], weight: ["500"], variable: "--font-jetbrains" });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL || "http://localhost:3000"),
  title: { default: "Long Loom — check before you ape", template: "%s · Long Loom" },
  description:
    "Paste a Solana token. Get a plain verdict — who holds it, what happens if they sell, what the creator can still do — woven into a Kente cloth you can seal on Solana. Data by Coingecko API.",
  applicationName: "Long Loom",
  appleWebApp: { capable: true, title: "Long Loom", statusBarStyle: "default" },
  icons: { apple: "/apple-touch-icon.png" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = { themeColor: "#FFF5E1" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${bricolage.variable} ${inter.variable} ${mono.variable}`}>
      <body>
        <WalletProvider>
        <div className="ll">
          <TopBar />
          <main className="wrap">{children}</main>
          <footer className="foot">
            <span>
              Data by <a href="https://www.coingecko.com/en/api">Coingecko API</a> · readings are risk estimates, not advice
            </span>
            <span>Recipes live on Solana</span>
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
