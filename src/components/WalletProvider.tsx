"use client";

import { ConnectionProvider, WalletProvider as AdapterProvider } from "@solana/wallet-adapter-react";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";
import "@solana/wallet-adapter-react-ui/styles.css";

// Wallets are found through the Wallet Standard (Phantom, Solflare, Backpack…), and on Android browsers the
// adapter also offers Mobile Wallet Adapter. We only ever ask for signMessage: never a transaction.
// The connection is unused for signing; devnet is where seals are minted (by the sponsor, server-side).
const ENDPOINT = "https://api.devnet.solana.com";

export function WalletProvider({ children }: { children: React.ReactNode }) {
  return (
    <ConnectionProvider endpoint={ENDPOINT}>
      <AdapterProvider wallets={[]} autoConnect>
        <WalletModalProvider>{children}</WalletModalProvider>
      </AdapterProvider>
    </ConnectionProvider>
  );
}
