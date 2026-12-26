"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { IconBell, IconCheck, IconHome, IconMe, IconPaste, IconReceipt, IconShield } from "./icons";
import { openPalette } from "./PastePalette";
import { ZEC_EDITION } from "@/lib/edition";
import { WalletsButton } from "./WalletsDialog";
import { WalletButton } from "./WalletButton";

const SOLANA_PATHS = ["/solana", "/oracle", "/copycats", "/watch", "/receipts", "/cloth", "/caller", "/scan"];
const ZEC_TABS = [
  { href: "/", label: "Home", phone: "Home", icon: IconHome, match: (p: string) => p === "/" },
  { href: "/bnb/tip", label: "Send a tip", phone: "Tip", icon: IconShield, match: (p: string) => p.startsWith("/bnb/tip") },
  { href: "/bnb", label: "Check a token", phone: "Check", icon: IconCheck, match: (p: string) => (p.startsWith("/bnb") && !p.startsWith("/bnb/tip")) || SOLANA_PATHS.some((s) => p.startsWith(s)) },
  { href: "/account", label: "Wallets", phone: "Wallets", icon: IconMe, match: (p: string) => p.startsWith("/account") },
];

const LONG_LOOM_TABS = [
  { href: "/", label: "Check", phone: "Check", icon: IconCheck, match: (p: string) => p === "/" || p.startsWith("/oracle") || p.startsWith("/copycats") },
  { href: "/watch", label: "Watch", phone: "Watch", icon: IconBell, match: (p: string) => p.startsWith("/watch") },
  { href: "/receipts", label: "Receipts", phone: "Receipts", icon: IconReceipt, match: (p: string) => p.startsWith("/receipts") || p.startsWith("/cloth") || p.startsWith("/caller") },
  { href: "/account", label: "Account", phone: "Me", icon: IconMe, match: (p: string) => p.startsWith("/account") },
  ...(process.env.NEXT_PUBLIC_ZB_ENABLED === "1" ? [{ href: "/bnb", label: "BNB", phone: "BNB", icon: IconCheck, match: (p: string) => p.startsWith("/bnb") }] : []),
];

const TABS = ZEC_EDITION ? ZEC_TABS : LONG_LOOM_TABS;
const Wallet = ZEC_EDITION ? WalletsButton : WalletButton;

function Brand({ height }: { height: number }) {
  return ZEC_EDITION ? (
    <Link className="brand zbrand" href="/" aria-label="Dead Threads, home" style={{ fontSize: height * 0.58 }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- SVG mark */}
      <img src="/brand/mark-iris.svg" alt="" height={height} width={height} />Dead Threads
    </Link>
  ) : (
    <Link className="brand" href="/" aria-label="Long Loom, home">
      {/* eslint-disable-next-line @next/next/no-img-element -- SVG wordmark */}
      <img src="/brand/logo.svg" alt="Long Loom" height={height} width={Math.round(height * 4.71)} />
    </Link>
  );
}

/** Desktop: sticky top bar. Phone (<768px): compact header. */
export function TopBar() {
  return (
    <>
      <header className="dnav">
        <nav aria-label="Main">
          <Brand height={36} />
          <div style={{ display: "flex", gap: 4, flex: 1 }}>
            <Suspense fallback={<TopLinks path="" />}><TopLinksLive /></Suspense>
          </div>
          <button type="button" className="btn line small" style={{ color: "var(--muted)", fontWeight: 500 }} onClick={openPalette}>
            <IconPaste />Paste anywhere
            <span className="mono" style={{ padding: "2px 7px", borderRadius: 6, background: "var(--sand)", color: "var(--ink)" }}>⌘K</span>
          </button>
          <Wallet />
        </nav>
      </header>
      <div className="mtop" style={{ position: "sticky", top: 0, zIndex: 20 }}>
        <div className="mbar" style={{ padding: "0 16px", minHeight: 56, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <Brand height={30} />
          <Wallet compact />
        </div>
      </div>
    </>
  );
}

/** Phone only: fixed, frosted bottom tabs. */
export function BottomTabs() {
  return (
    <nav className="mtabs" aria-label="Main">
      <Suspense fallback={<Tabs path="" />}><TabsLive /></Suspense>
    </nav>
  );
}

// The current tab depends on the URL, which is request data: read it inside <Suspense>.
const TopLinksLive = () => <TopLinks path={usePathname()} />;
const TabsLive = () => <Tabs path={usePathname()} />;

function TopLinks({ path }: { path: string }) {
  return TABS.map((t) => (
    <Link key={t.href} className="navl" href={t.href} aria-current={t.match(path) ? "page" : undefined}>{t.label}</Link>
  ));
}

function Tabs({ path }: { path: string }) {
  return TABS.map((t) => (
    <Link key={t.href} className="tab" href={t.href} aria-current={t.match(path) ? "page" : undefined}>
      <t.icon />{t.phone}
    </Link>
  ));
}
