import "server-only";
import { sendNotification, setVapidDetails } from "web-push";
import { cgPlan } from "./cgPlan";
import { todaysCheck, type Check } from "./check";
import { siteUrl } from "./png";
import { db } from "./supabase";
import { stateOf } from "./watch";
import { duePick, evaluate, rulesFrom, type Alert, type RuleId, type WatchState } from "./watchRules";

// Alerts: the cron re-reads watched tokens, applies the rules, and sends browser (Web Push) and Telegram messages.
// Every alert ends "Data by Coingecko API" and links to the verdict.

const ATTRIBUTION = "Data by Coingecko API";
const MAX_TOKENS_PER_RUN = 40;

let vapidReady: boolean | null = null;
function vapid(): boolean {
  if (vapidReady !== null) return vapidReady;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  vapidReady = !!(pub && priv);
  // The subject must be https: or mailto: (push services reject http://localhost).
  const site = siteUrl();
  const subject = process.env.VAPID_SUBJECT ?? (site.startsWith("https://") ? site : "https://github.com/WISEONExyz/long-loom");
  if (vapidReady) setVapidDetails(subject, pub!, priv!);
  return vapidReady;
}

export async function sendTelegram(chatId: number | string, text: string, extra: Record<string, unknown> = {}): Promise<boolean> {
  const bot = process.env.TELEGRAM_BOT_TOKEN;
  if (!bot) return false;
  const r = await fetch(`https://api.telegram.org/bot${bot}/sendMessage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: false, ...extra }),
  }).catch(() => null);
  if (!r?.ok) console.error("telegram send failed", r?.status);
  return !!r?.ok;
}

async function sendPush(watcher: string, payload: { title: string; body: string; url: string }) {
  if (!vapid()) return 0;
  const { data, error } = await db().from("push_subscriptions").select("endpoint, keys").eq("watcher_id", watcher);
  if (error) throw new Error(`Supabase read subscriptions failed: ${error.message}`);
  let sent = 0;
  for (const s of data ?? []) {
    try {
      await sendNotification({ endpoint: s.endpoint, keys: s.keys as { p256dh: string; auth: string } }, JSON.stringify(payload), { TTL: 3600 });
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await db().from("push_subscriptions").delete().eq("endpoint", s.endpoint); // gone
      else console.error("push failed", code);
    }
  }
  return sent;
}

/** A test alert to every channel of one watcher (the "Send a test alert" button). */
export async function testAlert(watcher: string) {
  const url = `${siteUrl()}/watch`;
  const push = await sendPush(watcher, { title: "Long Loom · test alert", body: `Alerts work. ${ATTRIBUTION}`, url });
  const { data } = await db().from("watchers").select("telegram_chat_id").eq("id", watcher).maybeSingle();
  const tg = data?.telegram_chat_id ? await sendTelegram(data.telegram_chat_id, `Long Loom · test alert\nAlerts work.\n${url}\n\n${ATTRIBUTION}`) : false;
  return { push, telegram: tg };
}

type WatchRow = { id: number; watcher_id: string; token: string; rules: unknown; last_state: WatchState | null; last_notified: Partial<Record<RuleId, string>> | null };

/** One cron run: check each watched token once, then evaluate every watcher's rules for it. */
export async function runWatchCron(now = new Date()) {
  const supa = db();
  const { data, error } = await supa.from("watches").select("id, watcher_id, token, rules, last_state, last_notified");
  if (error) throw new Error(`Supabase read watches failed: ${error.message}`);
  const rows = (data ?? []) as WatchRow[];
  const all = [...new Set(rows.map((r) => r.token))];
  const demo = cgPlan().demo;
  // Free plan: one token an hour. The latest attempt counts, whichever watcher's row holds it.
  const tokens = demo
    ? duePick(all.map((token) => ({ token, checkedAt: rows.filter((r) => r.token === token).map((r) => r.last_state?.checkedAt ?? "").sort().at(-1) || null })), now)
    : all.slice(0, MAX_TOKENS_PER_RUN);
  const chats = new Map<string, number | null>();
  let checked = 0, alerts = 0, failed = 0;

  for (const token of tokens) {
    let check: Check | null = null;
    try { check = await todaysCheck(token); } catch { /* counted below */ }
    if (!check || check.stale) { // never alert on stale data
      failed++;
      // Note the attempt, so a token that keeps failing waits its turn instead of blocking the others
      if (demo) for (const row of rows.filter((r) => r.token === token && r.last_state))
        await supa.from("watches").update({ last_state: { ...row.last_state, checkedAt: now.toISOString() } }).eq("id", row.id);
      continue;
    }
    checked++;
    for (const row of rows.filter((r) => r.token === token)) {
      const state = stateOf(check, row.last_state);
      const res = evaluate(rulesFrom(row.rules), row.last_state, state, row.last_notified ?? {}, now);
      for (const a of res.alerts) {
        alerts++;
        await deliver(row.watcher_id, token, a, chats);
      }
      const up = await supa.from("watches").update({ last_state: demo ? { ...res.state, checkedAt: now.toISOString() } : res.state, last_notified: res.lastNotified }).eq("id", row.id);
      if (up.error) console.error("watch update failed", row.id, up.error.message);
    }
  }
  return { watches: rows.length, tokens: tokens.length, checked, failed, alerts };
}

async function deliver(watcher: string, token: string, a: Alert, chats: Map<string, number | null>) {
  const url = `${siteUrl()}/oracle/${token}`;
  await sendPush(watcher, { title: a.title, body: `${a.body} ${ATTRIBUTION}`, url });
  if (!chats.has(watcher)) {
    const { data } = await db().from("watchers").select("telegram_chat_id").eq("id", watcher).maybeSingle();
    chats.set(watcher, (data?.telegram_chat_id as number | null) ?? null);
  }
  const chat = chats.get(watcher);
  if (chat) await sendTelegram(chat, `${a.title}\n${a.body}\n${url}\n\n${ATTRIBUTION}`);
}
