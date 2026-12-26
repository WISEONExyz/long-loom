"use client";

import { ConnectionProvider, WalletProvider as AdapterProvider } from "@solana/wallet-adapter-react";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";
import "@solana/wallet-adapter-react-ui/styles.css";
import { ZEC_EDITION } from "@/lib/edition";
import { NoirProvider } from "./NoirProvider";
import { WalletsProvider } from "./WalletsDialog";

// Wallets are found through the Wallet Standard (Phantom, Solflare, Backpack…), and on Android browsers the
// adapter also offers Mobile Wallet Adapter. We only ever ask these for signMessage: never a transaction.
// The connection is unused for signing; devnet is where seals are minted (by the sponsor, server-side).
// The BNB Chain × Zcash edition swaps the Solana-only picker for one window with Zcash and Solana wallets.
const Picker = ZEC_EDITION ? WalletsProvider : WalletModalProvider;
const ENDPOINT = "https://api.devnet.solana.com";

export function WalletProvider({ children }: { children: React.ReactNode }) {
  return (
    <ConnectionProvider endpoint={ENDPOINT}>
      <AdapterProvider wallets={[]} autoConnect>
        <NoirProvider><Picker>{children}</Picker></NoirProvider>
      </AdapterProvider>
    </ConnectionProvider>
  );
}
