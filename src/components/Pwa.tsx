"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

/** Registers /sw.js once per page load (alerts + installability). */
export function ServiceWorker() {
  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return null;
}

type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

// Chrome fires beforeinstallprompt once, often before React mounts the card: keep it at module level.
let deferred: BIPEvent | null = null;
const listeners = new Set<() => void>();
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e as BIPEvent; listeners.forEach((l) => l()); });
  window.addEventListener("appinstalled", () => { deferred = null; listeners.forEach((l) => l()); });
}
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

type Mode = "none" | "android" | "ios";
function mode(): Mode {
  const standalone = matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
  if (standalone || !matchMedia("(pointer: coarse)").matches) return "none"; // installed already, or desktop
  if (localStorage.getItem("ll_install_dismissed")) return "none";
  if (deferred) return "android";
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) && !/crios|fxios|edgios/i.test(navigator.userAgent);
  return ios ? "ios" : "none";
}

/** Phone-only "Add Long Loom to your home screen" card. Renders nothing on desktop or once installed. */
export function InstallCard({ compact = false }: { compact?: boolean }) {
  const m = useSyncExternalStore(subscribe, mode, () => "none" as Mode);
  const [gone, setGone] = useState(false);
  if (m === "none" || gone) return null;

  const dismiss = () => { localStorage.setItem("ll_install_dismissed", "1"); setGone(true); };
  async function install() {
    if (!deferred) return;
    await deferred.prompt();
    const { outcome } = await deferred.userChoice;
    deferred = null;
    if (outcome === "accepted") setGone(true);
  }

  return (
    <aside className="card phonef in" aria-label="Install Long Loom" style={{ marginTop: 14, gap: 14, alignItems: "center", padding: compact ? 14 : 18 }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- static app icon */}
      <img src="/icon-192.png" alt="" width={48} height={48} style={{ borderRadius: 12, flex: "none" }} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{ fontWeight: 700 }}>Add Long Loom to your home screen</p>
        {m === "android" ? (
          <p className="hint">Then share any message with a contract address straight to Long Loom.</p>
        ) : (
          <p className="hint">Tap <strong>Share</strong> <span aria-hidden="true">⎋</span> then <strong>Add to Home Screen</strong>. Needed for alerts on iPhone (iOS 16.4+).</p>
        )}
        <div className="row" style={{ gap: 8, marginTop: 10 }}>
          {m === "android" && <button type="button" className="btn ink small" onClick={install}>Add to home screen</button>}
          <button type="button" className="btn line small" onClick={dismiss}>Not now</button>
        </div>
      </div>
    </aside>
  );
}
