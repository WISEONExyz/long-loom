"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { IconBell, IconCheck, IconMe, IconPaste, IconReceipt } from "./icons";
import { openPalette } from "./PastePalette";
import { WalletButton } from "./WalletButton";

const TABS = [
  { href: "/", label: "Check", phone: "Check", icon: IconCheck, match: (p: string) => p === "/" || p.startsWith("/oracle") || p.startsWith("/copycats") },
  { href: "/watch", label: "Watch", phone: "Watch", icon: IconBell, match: (p: string) => p.startsWith("/watch") },
  { href: "/receipts", label: "Receipts", phone: "Receipts", icon: IconReceipt, match: (p: string) => p.startsWith("/receipts") || p.startsWith("/cloth") || p.startsWith("/caller") },
  { href: "/account", label: "Account", phone: "Me", icon: IconMe, match: (p: string) => p.startsWith("/account") },
  ...(process.env.NEXT_PUBLIC_ZB_ENABLED === "1" ? [{ href: "/bnb", label: "BNB", phone: "BNB", icon: IconCheck, match: (p: string) => p.startsWith("/bnb") }] : []),
];

/** Desktop: sticky top bar. Phone (<768px): compact header. */
export function TopBar() {
  return (
    <>
      <header className="dnav">
        <nav aria-label="Main">
          <Link className="brand" href="/" aria-label="Long Loom, home">{/* eslint-disable-next-line @next/next/no-img-element -- SVG wordmark */}<img src="/brand/logo.svg" alt="Long Loom" height={36} width={170} /></Link>
          <div style={{ display: "flex", gap: 4, flex: 1 }}>
            <Suspense fallback={<TopLinks path="" />}><TopLinksLive /></Suspense>
          </div>
          <button type="button" className="btn line small" style={{ color: "#5E3023", fontWeight: 500 }} onClick={openPalette}>
            <IconPaste />Paste anywhere
            <span className="mono" style={{ padding: "2px 7px", borderRadius: 6, background: "#F4D6A0", color: "#2B1A12" }}>⌘K</span>
          </button>
          <WalletButton />
        </nav>
      </header>
      <div className="mtop" style={{ position: "sticky", top: 0, zIndex: 20 }}>
        <div style={{ background: "rgba(255,245,225,.92)", backdropFilter: "blur(14px)", borderBottom: "1px solid rgba(94,48,35,.14)", padding: "0 16px", minHeight: 56, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <Link className="brand" href="/" aria-label="Long Loom, home">{/* eslint-disable-next-line @next/next/no-img-element -- SVG wordmark */}<img src="/brand/logo.svg" alt="Long Loom" height={30} width={141} /></Link>
          <WalletButton compact />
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
