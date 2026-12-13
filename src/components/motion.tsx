"use client";

import { useEffect, useRef } from "react";

const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const fine = () => typeof window !== "undefined" && window.matchMedia("(hover: hover) and (pointer: fine)").matches;

/** Counts up to `value` once (ease-out, 1.1s). The real number is rendered first, so no-JS and reduced motion just show it. */
export function CountUp({ value, decimals = 0 }: { value: number; decimals?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const fmt = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  useEffect(() => {
    const el = ref.current;
    if (!el || reduced()) return;
    let raf = 0;
    let start: number | null = null;
    const step = (ts: number) => {
      start ??= ts;
      const p = Math.min(1, (ts - start) / 1100);
      el.textContent = fmt(value * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); el.textContent = fmt(value); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fmt only depends on decimals
  }, [value, decimals]);
  return <span ref={ref}>{fmt(value)}</span>;
}

const BUZZ = { high: [60, 40, 60], caution: [40], lower: [15] } as const;

/** The verdict card: cursor spotlight on desktop; a short vibration by risk level on Android. */
export function VerdictCard({ level, className, children }: { level: keyof typeof BUZZ; className: string; children: React.ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!reduced() && "vibrate" in navigator) navigator.vibrate([...BUZZ[level]]);
  }, [level]);
  function move(e: React.MouseEvent<HTMLElement>) {
    if (reduced() || !fine() || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    ref.current.style.backgroundImage =
      `radial-gradient(420px circle at ${e.clientX - r.left}px ${e.clientY - r.top}px, rgba(255,228,109,.16), transparent 60%)`;
  }
  return (
    <article ref={ref} className={className} onMouseMove={move} style={{ position: "relative", overflow: "hidden", padding: 28 }}>
      {children}
    </article>
  );
}

/** 3D tilt that follows the cursor (desktop only). */
export function Tilt({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  function move(e: React.MouseEvent<HTMLDivElement>) {
    if (reduced() || !fine() || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5;
    const py = (e.clientY - r.top) / r.height - 0.5;
    ref.current.style.transform = `perspective(900px) rotateX(${(-py * 8).toFixed(2)}deg) rotateY(${(px * 10).toFixed(2)}deg)`;
  }
  return (
    <div ref={ref} onMouseMove={move} onMouseLeave={() => ref.current && (ref.current.style.transform = "")} style={{ transition: "transform .2s" }}>
      {children}
    </div>
  );
}
