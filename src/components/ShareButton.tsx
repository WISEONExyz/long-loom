"use client";

import { useState } from "react";
import { IconShare } from "./icons";

/** Native share sheet where there is one (phones), else copy the link. The link's preview image is the card. */
export function ShareButton({ title, label = "Share card" }: { title: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  async function share() {
    const url = window.location.href;
    try {
      if (navigator.share) return await navigator.share({ title, url });
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* user closed the sheet */ }
  }
  return (
    <button type="button" className="btn line" onClick={share}>
      <IconShare />{copied ? "Link copied" : label}
      <span className="sr-only" aria-live="polite">{copied ? "Link copied" : ""}</span>
    </button>
  );
}
