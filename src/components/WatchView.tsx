"use client";

import { APP_NAME } from "@/lib/edition";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { findAddress } from "@/lib/address";
import type { RiskLevel } from "@/lib/risk";
import { HOLDER_RULES, RULES, type RuleId, type Rules } from "@/lib/watchRules";
import { LevelPill } from "./risk-ui";

type Item = { token: string; symbol: string | null; rules: Rules; level: string | null; headline: string | null };
type List = { watches: Item[]; telegram: boolean; pushDevices: number };

const VAPID = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";
const isLevel = (v: string | null): v is RiskLevel => v === "High risk" || v === "Caution" || v === "Lower risk";
const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

function b64ToBytes(b64: string) {
  const s = atob((b64 + "=".repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

async function api(method: string, path: string, body?: unknown): Promise<List> {
  const r = await fetch(path, { method, headers: body ? { "content-type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined, cache: "no-store" });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? "Something went wrong.");
  return j as List;
}

export function WatchView({ limited }: { limited: boolean }) {
  const router = useRouter();
  const params = useSearchParams();
  const [list, setList] = useState<List | null>(null);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(() => api("GET", "/api/watch").then(setList).catch((e) => setError(e.message)), []);

  const add = useCallback(async (raw: string) => {
    const token = findAddress(raw);
    if (!token) { setError("No Solana address in that. Paste the token's address or a pump.fun link."); return; }
    setError(null);
    setBusy("add");
    try { setList(await api("POST", "/api/watch", { token })); setInput(""); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(null); }
  }, []);

  // Coming from a verdict's Watch button: /watch?token=<address> adds it.
  useEffect(() => {
    const t = params.get("token");
    // deferred a tick so no state is set synchronously inside the effect
    void Promise.resolve().then(() => (t ? add(t).then(() => router.replace("/watch")) : refresh()));
    const onFocus = () => void refresh(); // back from Telegram after connecting
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [params, add, refresh, router]);

  async function toggleRule(it: Item, rule: RuleId, on: boolean) {
    try { setList(await api("PATCH", "/api/watch", { token: it.token, rules: { ...it.rules, [rule]: on } })); }
    catch (e) { setError((e as Error).message); }
  }

  async function remove(it: Item) {
    try { setList(await api("DELETE", `/api/watch?token=${it.token}`)); }
    catch (e) { setError((e as Error).message); }
  }

  return (
    <section className="grid">
      <div className="c8 stack" style={{ gap: 16 }}>
        <form className="card in" style={{ padding: 16 }} onSubmit={(e) => { e.preventDefault(); void add(input); }}>
          <div className="field">
            <label htmlFor="add">Add a token</label>
            <div className="row mcol" style={{ gap: 10 }}>
              <input id="add" className="input mono" style={{ flex: "1 1 300px" }} placeholder="Paste an address" value={input}
                onChange={(e) => { setInput(e.target.value); setError(null); }} autoComplete="off" spellCheck={false} />
              <button className="btn ink" disabled={busy === "add"}>{busy === "add" ? "Reading…" : "Watch it"}</button>
            </div>
          </div>
          {error && <p role="alert" className="err" style={{ marginTop: 10 }}>{error}</p>}
        </form>

        {!list && <p className="card muted loading">Loading your watch list…</p>}
        {list && list.watches.length === 0 && (
          <p className="card muted">Nothing watched yet. Add a token above, or press Watch on any verdict. Up to 10 tokens, no wallet needed.</p>
        )}
        {list?.watches.map((it) => (
          <article key={it.token} className="card in">
            <div className="row between" style={{ flexWrap: "nowrap" }}>
              <Link href={`/oracle/${it.token}`} className="row" style={{ gap: 12, flexWrap: "nowrap", textDecoration: "none", color: "var(--ink)" }}>
                {/* eslint-disable-next-line @next/next/no-img-element -- generated PNG thumbnail */}
                <img className="thumb" src={`/api/preview/${it.token}`} alt="" style={{ width: 52, height: 52 }} />
                <span>
                  <span className="h3" style={{ display: "block" }}>{it.symbol ?? short(it.token)}</span>
                  {isLevel(it.level) && <span style={{ display: "inline-block", marginTop: 4 }}><LevelPill level={it.level} /></span>}
                </span>
              </Link>
              <button type="button" className="btn line small" aria-label={`Stop watching ${it.symbol ?? it.token}`} onClick={() => remove(it)}>Remove</button>
            </div>
            <fieldset style={{ margin: "12px 0 0", padding: "6px 0 0", border: 0, borderTop: "1px solid rgb(var(--line) / .14)" }}>
              <legend className="sr-only">Alert me when, for {it.symbol ?? it.token}</legend>
              {(Object.keys(RULES) as RuleId[]).filter((r) => !limited || !HOLDER_RULES.includes(r)).map((r) => (
                <label key={r} className="sw">
                  <span>{RULES[r]}</span>
                  <input type="checkbox" checked={it.rules[r]} onChange={(e) => toggleRule(it, r, e.target.checked)} />
                </label>
              ))}
            </fieldset>
          </article>
        ))}
      </div>

      <aside className="c4 stack" style={{ gap: 16 }}>
        <Channels list={list} onChange={refresh} />
        <div className="card dark in">
          <p className="lbl">Example alert</p>
          <div style={{ marginTop: 12, padding: 14, borderRadius: 14, background: "var(--dark-2)" }}>
            <p style={{ fontWeight: 700 }}>AVA · sells jumped to 71%</p>
            <p className="muted" style={{ fontSize: 14, marginTop: 4 }}>71% of the last hour&apos;s volume was selling. Verdict: High risk. Tap to see the reading.</p>
            <p style={{ fontSize: 12, marginTop: 8, color: "var(--on-dark-muted)" }}>Data by Coingecko API</p>
          </div>
          <p className="muted" style={{ fontSize: 14, marginTop: 12 }}>{limited ? "Watched tokens are checked in turn, one an hour." : "Checked every 15 minutes."} At most one alert per rule every 6 hours.</p>
        </div>
      </aside>
    </section>
  );
}

function Channels({ list, onChange }: { list: List | null; onChange: () => void }) {
  const [push, setPush] = useState<"unsupported" | "unconfigured" | "denied" | "off" | "on" | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    (async () => {
      let s: typeof push;
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) s = "unsupported";
      else if (!VAPID) s = "unconfigured";
      else if (Notification.permission === "denied") s = "denied";
      else {
        const reg = await navigator.serviceWorker.getRegistration("/sw.js");
        s = (await reg?.pushManager.getSubscription()) ? "on" : "off";
      }
      if (live) setPush(s);
    })();
    return () => { live = false; };
  }, []);

  async function togglePush(on: boolean) {
    setMsg(null);
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      if (on) {
        if ((await Notification.requestPermission()) !== "granted") { setPush("denied"); return; }
        const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(VAPID) });
        const r = await fetch("/api/push/subscribe", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(sub.toJSON()) });
        if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? "Couldn't turn on browser alerts.");
        setPush("on");
      } else {
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          await fetch("/api/push/subscribe", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) });
          await sub.unsubscribe();
        }
        setPush("off");
      }
      onChange();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  async function connectTelegram() {
    setMsg(null);
    const r = await fetch("/api/watch/telegram", { method: "POST" });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setMsg({ ok: false, text: j.error ?? "Couldn't make a Telegram link." }); return; }
    window.open(j.url, "_blank", "noopener");
    setMsg({ ok: true, text: "Press Start in Telegram, then come back here." });
  }

  async function test() {
    setMsg(null);
    const r = await fetch("/api/watch/test", { method: "POST" });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setMsg({ ok: false, text: j.error ?? "Couldn't send a test." }); return; }
    setMsg({ ok: true, text: j.push || j.telegram ? `Test sent${j.push ? ` to ${j.push} browser${j.push > 1 ? "s" : ""}` : ""}${j.telegram ? `${j.push ? " and" : ""} to Telegram` : ""}.` : "No alert channels are on yet." });
  }

  const pushHint = {
    unsupported: `This browser can't show alerts. On iPhone, add ${APP_NAME} to your home screen first (iOS 16.4+).`,
    unconfigured: "Browser alerts aren't set up on this server yet.",
    denied: "Notifications are blocked for this site. Allow them in your browser's site settings.",
    off: "Off",
    on: "On · notifications allowed",
  } as const;

  return (
    <div className="card in">
      <h2 className="h3">Where alerts go</h2>
      <label className="sw" style={{ marginTop: 8 }}>
        <span><strong>This browser</strong><br /><span className="hint">{push ? pushHint[push] : "Checking…"}</span></span>
        <input type="checkbox" checked={push === "on"} disabled={busy || !(push === "on" || push === "off")}
          onChange={(e) => togglePush(e.target.checked)} />
      </label>
      <p className="hint phone" style={{ margin: "4px 0 8px" }}>On iPhone, add {APP_NAME} to your home screen first.</p>
      <div className="sw" style={{ borderTop: "1px solid rgb(var(--line) / .14)", paddingTop: 10, marginTop: 6 }}>
        <span><strong>Telegram</strong><br /><span className="hint">{list?.telegram ? "Connected" : "Not connected"}</span></span>
        {!list?.telegram && <button type="button" className="btn line small" onClick={connectTelegram}>Connect</button>}
      </div>
      {(push === "on" || list?.telegram) && (
        <button type="button" className="btn line small" style={{ marginTop: 12 }} onClick={test}>Send a test alert</button>
      )}
      {msg && <p role={msg.ok ? "status" : "alert"} className={msg.ok ? "hint" : "err"} style={{ marginTop: 10 }}>{msg.text}</p>}
    </div>
  );
}
