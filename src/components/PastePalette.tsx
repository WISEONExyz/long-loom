"use client";

import { useEffect, useRef, useState } from "react";
import { BnbForm } from "@/app/bnb/BnbForm";
import { ZEC_EDITION } from "@/lib/edition";
import { CheckForm } from "./CheckForm";

const Form = ZEC_EDITION ? BnbForm : CheckForm;

const EVENT = "longloom:palette";
/** Open the ⌘K paste palette from anywhere (the top bar button uses this). */
export const openPalette = () => window.dispatchEvent(new Event(EVENT));

/** Desktop: ⌘K / Ctrl+K opens a dialog with the check form. */
export function PastePalette() {
  const ref = useRef<HTMLDialogElement>(null);
  const [n, setN] = useState(0); // remount the form each time so it starts empty and focused

  useEffect(() => {
    const open = () => { setN((x) => x + 1); if (!ref.current?.open) ref.current?.showModal(); };
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); open(); }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener(EVENT, open);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener(EVENT, open); };
  }, []);

  return (
    <dialog ref={ref} className="palette" aria-label="Check a token"
      onClick={(e) => { if (e.target === ref.current) ref.current.close(); }}>
      <div className="card" style={{ padding: 20 }}>
        {n > 0 && <Form key={n} autoFocus onDone={() => ref.current?.close()} />}
      </div>
    </dialog>
  );
}
