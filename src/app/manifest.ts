import type { MetadataRoute } from "next";

// Installable web app. share_target lets Android put Long Loom in the share sheet:
// share a message with a contract address from Telegram/X → /share → the verdict.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Long Loom — check before you ape",
    short_name: "Long Loom",
    description: "Paste a Solana token and get a plain verdict. Watch it, and seal today's reading as a receipt. Data by Coingecko API.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#FFF5E1",
    theme_color: "#FFF5E1",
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
