"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { findBnbAddress } from "@/lib/zb/address";
import { BATCH_TIMES } from "@/lib/zb/batch";
import { useNoir } from "@/components/NoirProvider";
import { AccountChanged, errorText, lostAccess, payDeposit } from "@/lib/zb/noirPay";
import type { Reason, TipView } from "@/lib/zb/tips";
import { findHashes, MAX_HASHES } from "@/lib/zb/verifyTip";
import { HoldButton } from "./HoldButton";

type Saved = { code: string; to: string; amount: string; expiresAt: string; text: string; askedAt?: string; txid?: string };

// The claim is kept in this browser, so a reload can't lose a paid deposit. The tokens and hashes aren't.
const KEY = "zb-tip", CHANGED = "zb-tip-changed";
const subscribe = (cb: () => void) => {
  window.addEventListener("storage", cb); window.addEventListener(CHANGED, cb);
  return () => { window.removeEventListener("storage", cb); window.removeEventListener(CHANGED, cb); };
};
function save(v: Saved | null) {
  if (v) localStorage.setItem(KEY, JSON.stringify(v)); else localStorage.removeItem(KEY);
  window.dispatchEvent(new Event(CHANGED));
}
function parse(raw: string): Saved | null {
  try { const v = JSON.parse(raw || "null"); return v && typeof v.code === "string" && typeof v.expiresAt === "string" ? v : null; } catch { return null; }
}

async function post<T>(url: string, body: unknown): Promise<T> {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  if (!r) throw new Error("No connection. Check your internet and try again.");
  const data = await r.json().catch(() => null);
  if (!r.ok || !data) throw new Error(data?.error ?? "Something went wrong. Try again.");
  return data as T;
}

export function TipForm() {
  const saved = parse(useSyncExternalStore(subscribe, () => localStorage.getItem(KEY) ?? "", () => ""));
  return saved ? <Pay key={saved.code} tip={saved} /> : <Proof />;
}

function Proof() {
  const id = useId();
  const [a, setA] = useState(""), [b, setB] = useState(""), [text, setText] = useState("");
  const [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null);
  const count = findHashes(text).length;

  async function submit() {
    if (!findBnbAddress(a) || !findBnbAddress(b)) return setError("Paste both token addresses. They start with 0x and have 40 more characters.");
    if (!count) return setError("Add at least one BNB transaction. Its hash starts with 0x and has 64 more characters.");
    if (count > MAX_HASHES) return setError(`Use ${MAX_HASHES} transactions at most.`);
    setBusy(true); setError(null);
    try { save(await post<Saved>("/api/bnb/tips", { tokenA: a, tokenB: b, hashes: findHashes(text) })); }
    catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  }

  return (
    <form className="card stack in" style={{ gap: 16 }} noValidate onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <h2 className="h3">1. Your proof</h2>
      {([["First token", a, setA], ["Second token", b, setB]] as const).map(([label, value, set], i) => (
        <div className="field" key={label}>
          <label htmlFor={`${id}${i}`}>{label}</label>
          <input id={`${id}${i}`} className="input mono" value={value} placeholder="0x…" autoComplete="off" spellCheck={false} onChange={(e) => { set(e.target.value); setError(null); }} />
        </div>
      ))}
      <div className="field">
        <label htmlFor={`${id}h`}>BNB transactions that link them, up to {MAX_HASHES}</label>
        <textarea id={`${id}h`} className="input mono" rows={5} style={{ padding: "14px 16px", resize: "vertical" }} value={text} placeholder={"0x…\n0x…"} autoComplete="off" spellCheck={false}
          aria-describedby={`${id}n`} onChange={(e) => { setText(e.target.value); setError(null); }} />
        <p id={`${id}n`} className="hint">{count ? `${count} found. ` : ""}Hashes or BscScan links. We only keep the hashes from this box.</p>
      </div>
      <details style={{ fontSize: 15 }}>
        <summary style={{ cursor: "pointer", fontWeight: 600, minHeight: 32 }}>What counts as proof?</summary>
        <ul style={{ margin: "8px 0 0", paddingLeft: 20, listStyle: "disc" }}>
          <li>A transfer of 1 BNB or more between the two wallets that created the tokens. That one transaction is enough.</li>
          <li>Or one main wallet that paid both creators before launch and got BNB back from both. Add those transfers and the two transactions that added each pool. Both pools must be empty now.</li>
        </ul>
      </details>
      <p role="alert" className="err break">{error}</p>
      <button type="submit" className="btn gold" disabled={busy}>{busy ? "Checking on BNB Chain…" : "Check my proof, free"}</button>
    </form>
  );
}

const REFUND: Record<Reason, string> = {
  late: "Your payment arrived after the 30 minutes were up.",
  wrong_amount: "The payment wasn't exactly 0.01 TAZ.",
  already_proven: "Someone else proved this link just before your payment arrived.",
  extra: "This tip was already paid for.",
  unknown_code: "We don't know that claim code.",
};

function Pay({ tip }: { tip: Saved }) {
  const { address: from, connect: connectWallet, forget } = useNoir(); // shared with the top bar
  const [busy, setBusy] = useState<"connect" | "pay" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<TipView | null>(null);
  const [offline, setOffline] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const { code } = tip;
  const asked = !!tip.askedAt;

  useEffect(() => { heading.current?.focus(); }, []);

  // Look for the payment every 10 seconds until the tip is settled
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>, stopped = false;
    const look = async () => {
      let done = false;
      try {
        const v = await post<TipView>("/api/bnb/tips/status", { code });
        if (stopped) return;
        setView(v); setOffline(false);
        done = v.state === "queued" || v.state === "refund" || (v.state === "expired" && !asked);
      } catch { if (stopped) return; setOffline(true); }
      if (!done) timer = setTimeout(look, 10_000);
    };
    look();
    return () => { stopped = true; clearTimeout(timer); };
  }, [code, asked]);

  async function run(kind: "connect" | "pay", job: () => Promise<void>) {
    setBusy(kind); setError(null);
    try { await job(); } catch (e) {
      if (lostAccess(e) || e instanceof AccountChanged) forget();
      setError(lostAccess(e) ? "Noir is no longer connected to this page. Connect it again." : errorText(e));
    } finally { setBusy(null); }
  }
  const connect = () => run("connect", connectWallet);
  const pay = () => run("pay", async () => {
    let opened = false;
    try {
      const txid = await payDeposit({ from: from!, to: tip.to, code, beforeAsking: () => { opened = true; save({ ...tip, askedAt: new Date().toISOString() }); } });
      save({ ...tip, askedAt: new Date().toISOString(), txid });
    } catch (e) {
      if (!opened || lostAccess(e)) throw e;
      throw new Error(`${errorText(e)}. Check Activity in Noir before you try again, in case it was sent.`);
    }
  });

  const state = view?.state ?? "waiting";
  const until = new Date(tip.expiresAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const settled = state === "queued" || state === "refund";

  return (
    <section className="card stack in" style={{ gap: 14 }}>
      <h2 className="h3" ref={heading} tabIndex={-1} style={{ outline: "none" }}>
        {state === "queued" ? (view?.paid ? "✓ You've been paid." : view?.recorded ? "✓ Your tip is on the public record." : "✓ Your tip is in.") : state === "refund" ? (view?.paid ? "✓ Your refund was sent." : "! We owe you a refund.") : state === "expired" && !asked ? "This claim has expired." : tip.txid ? "Waiting for your payment…" : "✓ Your proof holds."}
      </h2>
      <div aria-live="polite" className="stack">
        {state === "queued" && <p>{view?.paid ? "We sent your deposit and reward to the address in your payment."
          : view?.recorded ? "It was published on BSC testnet. Next we send back your deposit with a reward. Payouts are done by hand, so this isn't instant."
          : `We received your deposit. Tips are published together at ${BATCH_TIMES}, so yours is harder to link to your payment. Then we send back your deposit with a reward.`}</p>}
        {state === "refund" && <p>{view?.reason ? REFUND[view.reason] : ""} {view?.paid ? "We sent your deposit back to the address in your payment." : "Your deposit will be sent back to the address in your payment. Refunds are done by hand."}</p>}
        {state === "expired" && (asked ? <p>The 30 minutes are up. If you paid in time, we&apos;ll still find it. If you paid late, you&apos;ll get a refund.</p> : <p>You didn&apos;t pay, so nothing was lost. Check your proof again to get a new claim code.</p>)}
        {state === "waiting" && !tip.txid && <p>{tip.text}</p>}
        {state === "waiting" && tip.txid && <p>Noir sent it. It shows up here after the next Zcash block, usually within 3 minutes. You can close this page.</p>}
        {offline && !settled && <p className="hint">We can&apos;t check for your payment right now. We&apos;ll keep trying.</p>}
      </div>

      <dl className="hint" style={{ margin: 0, display: "grid", gap: 4 }}>
        <div><dt style={{ display: "inline", fontWeight: 600 }}>Claim code: </dt><dd className="mono" style={{ display: "inline", margin: 0 }}>{code}</dd></div>
        {state === "waiting" && !tip.txid && <div><dt style={{ display: "inline", fontWeight: 600 }}>Pay before: </dt><dd style={{ display: "inline", margin: 0 }}>{until}</dd></div>}
      </dl>

      {state === "waiting" && !tip.txid && (
        <div className="stack" style={{ borderTop: "1px solid rgb(var(--line) / .14)", paddingTop: 14 }}>
          <h3 className="h3" style={{ fontSize: 17 }}>2. Pay the {tip.amount} TAZ deposit</h3>
          <p className="hint">You need the Noir wallet, version 2.3.0 or newer, in Chrome on a computer, set to testnet. TAZ is test money with no value.</p>
          {asked && <p className="err">You already opened a payment for this tip. Check Activity in Noir first, so you don&apos;t pay twice.</p>}
          {from
            ? <HoldButton label={`Pay ${tip.amount} TAZ`} busy={busy === "pay" ? "Approve in Noir…" : null} disabled={busy !== null} onConfirm={pay} />
            : <button type="button" className="btn ink" disabled={busy !== null} onClick={connect}>{busy === "connect" ? "Approve in Noir…" : "Connect Noir"}</button>}
        </div>
      )}
      <p role="alert" className="err break">{error}</p>

      {settled || (state === "expired" && !asked) ? (
        <button type="button" className="btn line" onClick={() => save(null)}>{settled ? "Clear this from my browser" : "Start again"}</button>
      ) : leaving ? (
        <div className="stack">
          <p className="hint">{asked ? "If you paid, we'll still find your deposit, but this page won't show what happens to it. Copy the claim code first." : "This claim code will be dropped."}</p>
          <div className="row"><button type="button" className="btn line small" onClick={() => save(null)}>Yes, forget it</button><button type="button" className="btn line small" onClick={() => setLeaving(false)}>Keep it</button></div>
        </div>
      ) : <button type="button" className="btn line small" disabled={busy !== null} onClick={() => setLeaving(true)}>Forget this tip</button>}
    </section>
  );
}
