import type { MetadataRoute } from "next";
import { ZEC_EDITION } from "@/lib/edition";

// Installable web app (icons from the Long Loom icon set: see ICONS-README.md).
// share_target lets Android put Long Loom in the share sheet: share a message with a contract address
// from Telegram/X → /share → the verdict.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Long Loom",
    short_name: "Long Loom",
    description: ZEC_EDITION ? "Check a BNB Chain token, and send private tips paid in shielded ZEC. Data by Coingecko API." : "Check a Solana token before the group chat does. Data by Coingecko API.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: ZEC_EDITION ? "#F3F4F6" : "#FFF5E1",
    theme_color: ZEC_EDITION ? "#14151A" : "#2B1A12",
    categories: ["finance", "utilities"],
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Check a token", url: "/", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
      { name: "Watch list", url: "/watch", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
      { name: "Receipts", url: "/receipts", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
    ],
    share_target: { action: "/share", method: "GET", params: { title: "title", text: "text", url: "url" } },
  };
}
