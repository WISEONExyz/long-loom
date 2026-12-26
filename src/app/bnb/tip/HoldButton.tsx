"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

const HOLD_MS = 2000;
const QUERY = "(prefers-reduced-motion: reduce)";
const watchMotion = (cb: () => void) => { const m = matchMedia(QUERY); m.addEventListener("change", cb); return () => m.removeEventListener("change", cb); };

/** Press and hold for 2 seconds, by pointer, Space or Enter. People who can't hold can switch to a normal button. */
export function HoldButton({ label, busy, disabled, onConfirm }: { label: string; busy: string | null; disabled: boolean; onConfirm: () => void }) {
  const reduced = useSyncExternalStore(watchMotion, () => matchMedia(QUERY).matches, () => false);
  const [picked, setPicked] = useState<boolean | null>(null);
  const [holding, setHolding] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const plain = picked ?? reduced;

  const stop = () => { if (timer.current) clearTimeout(timer.current); timer.current = null; setHolding(false); };
  const start = () => {
    if (disabled || timer.current) return;
    setHolding(true);
    timer.current = setTimeout(() => { stop(); onConfirm(); }, HOLD_MS);
  };
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const isKey = (e: React.KeyboardEvent) => e.key === " " || e.key === "Enter";
  return (
    <div className="stack" style={{ gap: 6 }}>
      {plain ? (
        <button type="button" className="btn gold" disabled={disabled} onClick={onConfirm}>{busy ?? label}</button>
      ) : (
        <button type="button" className="btn ink" disabled={disabled} style={{ position: "relative", overflow: "hidden", touchAction: "none", userSelect: "none" }}
          onPointerDown={(e) => { if (e.button === 0) start(); }} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} onBlur={stop}
          onContextMenu={(e) => e.preventDefault()}
          onKeyDown={(e) => { if (isKey(e)) { e.preventDefault(); if (!e.repeat) start(); } }} onKeyUp={(e) => { if (isKey(e)) { e.preventDefault(); stop(); } }}>
          <span aria-hidden="true" style={{ position: "absolute", inset: 0, background: "var(--hold)", transformOrigin: "left", transform: `scaleX(${holding ? 1 : 0})`, transition: `transform ${holding ? HOLD_MS : 150}ms linear` }} />
          <span style={{ position: "relative" }}>{busy ?? (holding ? "Keep holding…" : `Hold to ${label[0].toLowerCase()}${label.slice(1)}`)}</span>
        </button>
      )}
      {!disabled && <button type="button" className="btn line small" onClick={() => { stop(); setPicked(!plain); }}>{plain ? "Use press and hold instead" : "Can't hold? Use a normal button"}</button>}
    </div>
  );
}
