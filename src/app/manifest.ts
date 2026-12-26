import type { MetadataRoute } from "next";
import { APP_NAME, ZEC_EDITION } from "@/lib/edition";

// Installable web app (icons from the Long Loom icon set: see ICONS-README.md).
// share_target lets Android put Long Loom in the share sheet: share a message with a contract address
// from Telegram/X → /share → the verdict.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: APP_NAME,
    short_name: APP_NAME,
    description: ZEC_EDITION ? "Send private tips about linked BNB Chain tokens and get paid in shielded ZEC. Data by Coingecko API." : "Check a Solana token before the group chat does. Data by Coingecko API.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: ZEC_EDITION ? "#D1D1DF" : "#FFF5E1",
    theme_color: ZEC_EDITION ? "#201633" : "#2B1A12",
    categories: ["finance", "utilities"],
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      ...(ZEC_EDITION ? [{ name: "Send a private tip", url: "/bnb/tip", icons: [{ src: "/icon-192.png", sizes: "192x192" }] }] : []),
      { name: "Check a token", url: ZEC_EDITION ? "/bnb" : "/", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
      { name: "Watch list", url: "/watch", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
      { name: "Receipts", url: "/receipts", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
    ],
    share_target: { action: "/share", method: "GET", params: { title: "title", text: "text", url: "url" } },
  };
}
