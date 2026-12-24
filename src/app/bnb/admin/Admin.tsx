"use client";

import { useState } from "react";
import type { AdminView, Due } from "@/lib/zb/adminServer";
import type { BatchResult } from "@/lib/zb/batchServer";
import { BATCH_TIMES } from "@/lib/zb/batch";

const BATCH_TEXT: Record<BatchResult["result"], string> = {
  not_set_up: "Publishing isn't set up on this server.",
  not_time: "It isn't batch time.",
  nothing: "No tips are waiting.",
  busy: "Another batch is being prepared. Try again in 3 minutes.",
  sent: "Sent, but not confirmed yet. Press the button again in a minute.",
  recorded: "Recorded on BSC testnet.",
  failed: "BSC testnet refused the batch. The tips are back in the queue.",
};
const bnb = (wei: string) => (Number(BigInt(wei) / BigInt(1e12)) / 1e6).toString();

export function Admin() {
  // The password stays in this page's memory only, so a reload asks for it again
  const [secret, setSecret] = useState("");
  const [view, setView] = useState<AdminView | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  async function act(body: { action: string; txid?: string; payoutTxid?: string }): Promise<boolean> {
    setBusy(true); setError(null); setNote(null);
    try {
      const r = await fetch("/api/bnb/admin", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${secret.trim()}` }, body: JSON.stringify(body) });
      const data = (await r.json().catch(() => null)) as { view?: AdminView; batch?: BatchResult | null; error?: string } | null;
      if (!r.ok || !data?.view) { setError(data?.error ?? "Something went wrong. Try again."); if (r.status === 401) setView(null); return false; }
      setView(data.view);
      if (data.batch) setNote(`${BATCH_TEXT[data.batch.result]}${data.batch.count ? ` Tips: ${data.batch.count}.` : ""}${data.batch.skipped ? ` ${data.batch.skipped} left out: the contract already lists that pair.` : ""}`);
      return true;
    } catch { setError("No connection. Try again."); return false; } finally { setBusy(false); }
  }

  if (!view) {
    return (
      <form className="card field" onSubmit={(e) => { e.preventDefault(); act({ action: "list" }); }}>
        <label htmlFor="secret">Admin password</label>
        <input id="secret" type="password" className="input" value={secret} autoComplete="off" onChange={(e) => setSecret(e.target.value)} />
        <p className="hint">This is ZB_ADMIN_SECRET. It needs at least 24 characters.</p>
        <p role="alert" className="err">{error}</p>
        <button type="submit" className="btn ink" disabled={busy || !secret}>{busy ? "Opening…" : "Open"}</button>
      </form>
    );
  }
  const { chain } = view;
  return (
    <>
      <section className="card stack">
        <h2 className="h3">Waiting to be published: {view.queued}</h2>
        <p className="muted">Batches go out at {BATCH_TIMES}. Publishing early makes it easier to match a tip to its deposit, so only do it for a demo.</p>
        {"problem" in chain ? <p className="err">{chain.problem}</p> : (
          <p className="hint break">Operator <span className="mono">{chain.operator}</span> has {bnb(chain.balanceWei)} test BNB.{chain.isOperator ? "" : " The contract doesn't accept this wallet as its operator."}</p>
        )}
        {view.batch && <p className="hint break">Last batch: {view.batch.status}{view.batch.txHash && <> · <span className="mono">{view.batch.txHash}</span></>}</p>}
        <button type="button" className="btn line" disabled={busy || "problem" in chain} onClick={() => act({ action: "batch" })}>{busy ? "Working…" : "Demo: publish a batch now"}</button>
        <p role="status">{note}</p>
      </section>
      <p role="alert" className="err break">{error}</p>
      <section className="stack">
        <h2 className="h3">To pay: {view.due.length}</h2>
        {view.due.length === 0 && <p className="card muted">Nothing is owed right now.</p>}
        {view.due.map((d) => <Pay key={d.txid} d={d} busy={busy} save={(payoutTxid) => act({ action: "paid", txid: d.txid, payoutTxid })} />)}
      </section>
      {view.paid.length > 0 && (
        <section className="stack">
          <h2 className="h3">Paid: {view.paid.length}</h2>
          {view.paid.map((d) => (
            <div key={d.txid} className="card stack" style={{ gap: 6 }}>
              <p><strong>✓ {d.amount} TAZ</strong> · {d.why}</p>
              <p className="hint break">Your payment <span className="mono">{d.payoutTxid}</span></p>
              <button type="button" className="btn line small" style={{ alignSelf: "flex-start" }} disabled={busy} onClick={() => act({ action: "undo", txid: d.txid })}>Wrong ID, undo</button>
            </div>
          ))}
        </section>
      )}
    </>
  );
}

function Pay({ d, busy, save }: { d: Due; busy: boolean; save: (payoutTxid: string) => void }) {
  const [id, setId] = useState("");
  const [copied, setCopied] = useState(false);
  return (
    <form className="card stack" onSubmit={(e) => { e.preventDefault(); save(id); }}>
      <p><strong>Send {d.amount} TAZ</strong> · {d.why}</p>
      <p className="mono break" style={{ fontSize: 13 }}>{d.to}</p>
      <button type="button" className="btn line small" style={{ alignSelf: "flex-start" }} onClick={() => navigator.clipboard.writeText(d.to).then(() => setCopied(true), () => setCopied(false))}>{copied ? "Copied" : "Copy address"}</button>
      <div className="field">
        <label htmlFor={d.txid}>After paying from Noir, paste the transaction ID</label>
        <input id={d.txid} className="input mono" value={id} autoComplete="off" spellCheck={false} onChange={(e) => setId(e.target.value)} />
      </div>
      <button type="submit" className="btn ink" disabled={busy || !id.trim()}>Mark as paid</button>
      <p className="hint break">For deposit <span className="mono">{d.txid}</span></p>
    </form>
  );
}
