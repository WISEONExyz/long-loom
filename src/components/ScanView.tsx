"use client";

import { SOLANA_HOME } from "@/lib/edition";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { findAddress } from "@/lib/address";
import { canScan, noopSubscribe } from "@/lib/canScan";

type Detect = (src: HTMLVideoElement | ImageBitmap) => Promise<string | null>;

/** Native BarcodeDetector where the browser has it (Android Chrome), else ZXing, loaded only then. */
async function makeDetector(): Promise<Detect> {
  const BD = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => { detect: (s: unknown) => Promise<{ rawValue: string }[]> } }).BarcodeDetector;
  if (BD) {
    const d = new BD({ formats: ["qr_code"] });
    return async (src) => (await d.detect(src))[0]?.rawValue ?? null;
  }
  const { BrowserQRCodeReader } = await import("@zxing/browser");
  const reader = new BrowserQRCodeReader();
  const canvas = document.createElement("canvas");
  return async (src) => {
    const w = src instanceof HTMLVideoElement ? src.videoWidth : src.width, h = src instanceof HTMLVideoElement ? src.videoHeight : src.height;
    if (!w || !h) return null;
    canvas.width = w; canvas.height = h;
    canvas.getContext("2d")!.drawImage(src, 0, 0, w, h);
    try { return reader.decodeFromCanvas(canvas).getText(); } catch { return null; }
  };
}

export function ScanView() {
  const supported = useSyncExternalStore(noopSubscribe, canScan, () => null);
  const router = useRouter();
  const video = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<"starting" | "scanning" | "denied" | "error">("starting");
  const [notice, setNotice] = useState<string | null>(null);
  const done = useRef(false);
  const lastBad = useRef("");

  const handle = useCallback((text: string) => {
    const address = findAddress(text);
    if (address) {
      done.current = true;
      navigator.vibrate?.(15);
      router.replace(`/oracle/${address}`);
      return true;
    }
    if (text !== lastBad.current) { lastBad.current = text; setNotice("That QR code has no Solana token address in it. Try another."); }
    return false;
  }, [router]);

  useEffect(() => {
    if (!supported) return;
    let stream: MediaStream | null = null, raf = 0, stopped = false;
    (async () => {
      try {
        const detect = await makeDetector();
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
        if (stopped) return;
        const v = video.current!;
        v.srcObject = stream;
        await v.play();
        setState("scanning");
        let last = 0, busy = false;
        const tick = async (t: number) => {
          if (stopped || done.current) return;
          raf = requestAnimationFrame(tick);
          if (busy || t - last < 200 || v.readyState < 2) return; // ~5 reads a second is plenty
          busy = true; last = t;
          const text = await detect(v).catch(() => null);
          busy = false;
          if (text) handle(text);
        };
        raf = requestAnimationFrame(tick);
      } catch (e) {
        if (!stopped) setState((e as Error).name === "NotAllowedError" ? "denied" : "error");
      }
    })();
    return () => { stopped = true; cancelAnimationFrame(raf); stream?.getTracks().forEach((t) => t.stop()); };
  }, [supported, handle]);

  async function fromPhoto(file: File | undefined) {
    if (!file) return;
    setNotice(null);
    try {
      const detect = await makeDetector();
      const text = await detect(await createImageBitmap(file));
      if (!text) setNotice("No QR code found in that picture.");
      else handle(text);
    } catch {
      setNotice("Couldn't read that picture.");
    }
  }

  if (supported === null) return <p className="card muted loading">Starting…</p>;
  if (!supported)
    return (
      <div className="card stack">
        <p>Scanning works on phones. On this device, paste the address instead.</p>
        <div><Link className="btn ink" href={SOLANA_HOME}>Paste an address</Link></div>
      </div>
    );

  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="scanbox">
        <video ref={video} playsInline muted aria-label="Camera view" />
        <div className="scanframe" aria-hidden="true" />
        {state !== "scanning" && (
          <div className="scanmsg">
            {state === "starting" && <p>Opening the camera…</p>}
            {state === "denied" && <p>Camera access is blocked. Allow the camera for this site in your browser settings, or pick a photo below.</p>}
            {state === "error" && <p>Couldn&apos;t open the camera. Pick a photo of the QR code below instead.</p>}
          </div>
        )}
      </div>
      <p className="hint" role="status" aria-live="polite">{notice ?? "Point at a QR code with a token address or a solana: link. It opens the verdict as soon as it reads one."}</p>
      <div className="row" style={{ gap: 10 }}>
        <label className="btn line" style={{ flex: 1 }}>
          Pick a photo
          <input type="file" accept="image/*" className="sr-only" onChange={(e) => fromPhoto(e.target.files?.[0])} />
        </label>
        <Link className="btn line" style={{ flex: 1 }} href={SOLANA_HOME}>Paste instead</Link>
      </div>
    </div>
  );
}
