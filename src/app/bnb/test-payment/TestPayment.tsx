"use client";

import { useState, useSyncExternalStore } from "react";
import { disconnectOldNoir, findNoir, zcashClient, type Installed } from "@/lib/zb/noirBridge";
import { DEPOSIT_TAZ, buildMemo, claimCode, isTestnetShielded, memoBytes } from "@/lib/zb/tipMemo";

type Payment = { code: string; memo: string; to: string; amount: string; startedAt: string; txid?: string; sentAt?: string; error?: string };

const PAYMENTS = "zb-test-payments", TREASURY = "zb-test-treasury", CHANGED = "zb-test-changed";

// Kept in this browser only, so a reload never loses a txid.
function subscribe(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener(CHANGED, cb);
  return () => { window.removeEventListener("storage", cb); window.removeEventListener(CHANGED, cb); };
}
function save(key: string, value: string) {
  localStorage.setItem(key, value);
  window.dispatchEvent(new Event(CHANGED));
}
function useSaved(key: string) {
  return useSyncExternalStore(subscribe, () => localStorage.getItem(key) ?? "", () => "");
}
function parsePayments(raw: string): Payment[] {
  try { const v = JSON.parse(raw || "[]"); return Array.isArray(v) ? v : []; } catch { return []; }
}
function savePayment(p: Payment) {
  const rest = parsePayments(localStorage.getItem(PAYMENTS) ?? "").filter((x) => x.code !== p.code);
  save(PAYMENTS, JSON.stringify([p, ...rest]));
}

const text = (e: unknown) => (e instanceof Error ? e.message : String(e));
// Noir names this method in its error when the site was disconnected or the account changed
const lostAccess = (e: unknown) => text(e).includes("zcash_requestAccounts");
const short = (a: string) => `${a.slice(0, 14)}…${a.slice(-8)}`;

type Account = { shielded: string; accounts: { id: string }[] };
const onTestnet = (r: unknown) => isTestnetShielded((r as Account).shielded ?? "");

async function installedNoir(): Promise<Installed> {
  const found = await findNoir();
  if (!found.old && !found.current) throw new Error("Noir isn't in this browser profile. Open this page in the Chrome profile where you added it, then reload.");
  return found;
}

export function TestPayment() {
  const treasury = useSaved(TREASURY);
  const payments = parsePayments(useSaved(PAYMENTS));
  const [from, setFrom] = useState<string | null>(null);
  const [accountId, setAccountId] = useState("");
  const [copies, setCopies] = useState(0);
  const [balance, setBalance] = useState<string | null>(null);
  const [busy, setBusy] = useState<"connect" | "balance" | "send" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const to = treasury.trim();
  const badAddress = to !== "" && !isTestnetShielded(to);
  const sameWallet = from !== null && to === from;

  async function readBalance(id = accountId) {
    // With two wallets connected, only take the balance that includes the account we connected
    const mine = (r: unknown) => { const list = (r as Partial<Account>).accounts; return !list || list.some((x) => x.id === id); };
    const b = await zcashClient(await installedNoir(), mine).getBalance();
    // synced: false means "not known yet", which is not the same as zero
    const own = b.accounts.find((x) => x.id === id) ?? b.accounts[0];
    const synced = own?.synced ?? false;
    setBalance(synced ? `${b.available ?? b.shielded} TAZ` : "still syncing");
  }

  /** After connecting or sending: a missing balance is fine, a lost connection is not. */
  async function tryBalance(id = accountId) {
    try { await readBalance(id); } catch (e) { if (lostAccess(e)) throw e; setBalance("not available yet"); }
  }

  async function run(kind: "connect" | "balance" | "send", job: () => Promise<void>) {
    setBusy(kind); setError(null);
    try { await job(); } catch (e) {
      if (lostAccess(e)) { setFrom(null); setBalance(null); setError("Noir is no longer connected to this page. Click Connect Noir and approve it."); }
      else setError(text(e));
    } finally { setBusy(null); }
  }

  const connect = () => run("connect", async () => {
    const installed = await installedNoir();
    setCopies(installed.current);
    let account = await zcashClient(installed, onTestnet).connect();
    if (installed.old && installed.current) {
      // Both kinds are on: drop the old one, then see whether the newer one was approved
      await disconnectOldNoir();
      const newer = await zcashClient(installed, onTestnet).getAccounts();
      if (!newer) throw new Error("That approval was for the old Noir, which can't pay on testnet. Click Connect Noir again and approve it in the newer Noir's window.");
      account = newer;
    }
    const { shielded, accounts } = account;
    if (!isTestnetShielded(shielded)) {
      setFrom(null); setBalance(null);
      throw new Error("This wallet isn't on testnet: its address doesn't start with utest1. In Noir, open Developer Settings and switch to Testnet.");
    }
    const id = (accounts.find((a) => a.addresses?.shielded === shielded) ?? accounts[0])?.id ?? "";
    setFrom(shielded); setAccountId(id);
    await tryBalance(id);
  });

  const send = () => run("send", async () => {
    const installed = await installedNoir();
    // 1.x builds predate NU8, so testnet would reject the payment
    if (!installed.current) throw new Error("This old Noir can connect, but testnet no longer accepts its payments. Send from Noir 2.3.0 or newer.");
    if (installed.old) await disconnectOldNoir(); // so only the newer one asks for approval
    const zcash = zcashClient(installed, (r) => typeof r === "string" || (r as Account).shielded === from);
    // The account can be switched in the wallet after connecting, so look again
    const now = await zcash.getAccounts();
    if (!now || now.shielded !== from) {
      setFrom(null); setBalance(null);
      throw new Error("The wallet account changed. Connect again.");
    }
    const code = claimCode(crypto.getRandomValues(new Uint8Array(16)));
    const memo = buildMemo(code, now.shielded);
    const payment: Payment = { code, memo, to, amount: DEPOSIT_TAZ, startedAt: new Date().toISOString() };
    savePayment(payment); // before asking the wallet, so the code survives a closed tab
    try {
      const txid = await zcash.sendTransaction({ to, amount: DEPOSIT_TAZ, memo, fundingSource: "shielded" });
      savePayment({ ...payment, txid, sentAt: new Date().toISOString() });
    } catch (e) {
      savePayment({ ...payment, error: text(e) });
      throw new Error(`${text(e)}. Check Activity in Noir before trying again, in case it was sent.`);
    }
    await tryBalance();
  });

  async function copy() {
    try { await navigator.clipboard.writeText(JSON.stringify(payments, null, 2)); setCopied(true); }
    catch { setError("Couldn't copy. Select the text instead."); }
  }

  return (
    <>
      <section className="card stack">
        <h2 className="h3">1. Connect the tipster wallet</h2>
        {from ? (
          <>
            <p className="mono break">{short(from)}</p>
            <p className="muted">Spendable: {balance ?? "checking…"}</p>
            <div className="row">
              <button className="btn line small" disabled={busy !== null} onClick={() => run("balance", () => readBalance())}>
                {busy === "balance" ? "Checking…" : "Refresh balance"}
              </button>
            </div>
          </>
        ) : (
          <button className="btn ink" disabled={busy !== null} onClick={connect}>
            {busy === "connect" ? "Approve in Noir…" : "Connect Noir"}
          </button>
        )}
      </section>

      {copies > 1 && (
        <p className="card notice">Two copies of Noir 2.x are on, so both will ask for approval. Switch one off in chrome://extensions, or approve only in the wallet that holds your TAZ.</p>
      )}

      <section className="card stack">
        <h2 className="h3">2. Send {DEPOSIT_TAZ} TAZ</h2>
        <div className="field">
          <label htmlFor="treasury">Treasury address</label>
          <input id="treasury" className="input mono" value={treasury} placeholder="utest1…" autoComplete="off" spellCheck={false}
            aria-invalid={badAddress || sameWallet} aria-describedby="treasury-note" onChange={(e) => save(TREASURY, e.target.value)} />
          <p id="treasury-note" className={badAddress || sameWallet ? "err" : "hint"}>
            {badAddress ? "This must be a testnet shielded address. It starts with utest1."
              : sameWallet ? "This is the wallet you're paying from. Use the treasury's own address."
              : "Paste the treasury's shielded address. Never paste a seed phrase or viewing key here."}
          </p>
        </div>
        <p className="hint">
          The memo holds a random claim code and this wallet&apos;s address for the refund{from ? ` (${memoBytes(buildMemo("0".repeat(16), from))} of 512 bytes)` : ""}.
        </p>
        <button className="btn gold" disabled={!from || !to || badAddress || sameWallet || busy !== null} onClick={send}>
          {busy === "send" ? "Approve in Noir…" : `Send ${DEPOSIT_TAZ} TAZ`}
        </button>
      </section>

      <p role="alert" className="err break">{error}</p>

      <section className="card stack">
        <div className="row between">
          <h2 className="h3">Payments sent: {payments.filter((p) => p.txid).length} of 3</h2>
          {payments.length > 0 && <button className="btn line small" onClick={copy}>{copied ? "Copied" : "Copy results"}</button>}
        </div>
        {payments.length === 0 && <p className="muted">Nothing sent yet. The test needs three payments.</p>}
        {payments.map((p) => (
          <div key={p.code} className="stack" style={{ gap: 4, borderTop: "1px solid rgb(var(--line) / .14)", paddingTop: 12 }}>
            <p><strong>{p.txid ? "✓ Sent" : p.error ? "✕ Not confirmed" : "? No answer from the wallet"}</strong> · {p.amount} TAZ · code <span className="mono">{p.code}</span></p>
            {p.txid && <a className="mono break" href={`https://testnet.cipherscan.app/tx/${encodeURIComponent(p.txid)}`} target="_blank" rel="noreferrer">{p.txid}</a>}
            {p.error && <p className="hint break">{p.error}</p>}
            <p className="hint">{p.sentAt ?? p.startedAt}</p>
          </div>
        ))}
        <p className="hint">Saved in this browser only. &ldquo;Sent&rdquo; means Noir returned a transaction ID, not that the treasury has received it.</p>
      </section>
    </>
  );
}
