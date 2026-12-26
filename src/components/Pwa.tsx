"use client";

import { APP_NAME } from "@/lib/edition";
import { useEffect, useState, useSyncExternalStore } from "react";

const BUILD = process.env.NEXT_PUBLIC_BUILD_ID ?? "dev";
const CHECK_EVERY_MS = 30 * 60_000;

/**
 * Registers /sw.js, and keeps an installed app current: an app left open in the background keeps running
 * the code it started with, so when it comes back to the front (or every 30 min) we ask which build is live
 * and offer a refresh. Never reloads by itself: someone may be halfway through sealing.
 */
export function ServiceWorker() {
  const [stale, setStale] = useState(false);

  useEffect(() => {
    let reg: ServiceWorkerRegistration | undefined;
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).then((r) => { reg = r; }).catch(() => {});
    if (BUILD === "dev") return;

    let last = Date.now();
    const check = async () => {
      last = Date.now();
      reg?.update().catch(() => {});
      try {
        const r = await fetch("/api/version", { cache: "no-store" });
        const { build } = (await r.json()) as { build?: string };
        if (build && build !== "dev" && build !== BUILD) setStale(true);
      } catch { /* offline: try again later */ }
    };
    const onVisible = () => { if (document.visibilityState === "visible") void check(); };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    const t = setInterval(() => { if (document.visibilityState === "visible" && Date.now() - last >= CHECK_EVERY_MS) void check(); }, 60_000);
    return () => { document.removeEventListener("visibilitychange", onVisible); window.removeEventListener("focus", onVisible); clearInterval(t); };
  }, []);

  if (!stale) return null;
  return (
    <div role="status" className="updatebar">
      <span>A new version of {APP_NAME} is ready.</span>
      <button type="button" className="btn gold small" onClick={() => window.location.reload()}>Refresh</button>
    </div>
  );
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
    <aside className="card phonef in" aria-label={`Install ${APP_NAME}`} style={{ marginTop: 14, gap: 14, alignItems: "center", padding: compact ? 14 : 18 }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- static app icon */}
      <img src="/icon-192.png" alt="" width={48} height={48} style={{ borderRadius: 12, flex: "none" }} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{ fontWeight: 700 }}>Add {APP_NAME} to your home screen</p>
        {m === "android" ? (
          <p className="hint">Then share any message with a contract address straight to {APP_NAME}.</p>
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
