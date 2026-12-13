import "server-only";
import { randomBytes, randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { isSolanaAddress } from "./address";
import { todaysCheck, type Check } from "./check";
import { db } from "./supabase";
import { DEFAULT_RULES, nextState, rulesFrom, type Rules, type WatchState } from "./watchRules";

// Watch needs no wallet: a random watcher id in an httpOnly cookie owns the list.

const COOKIE = "ll_watcher";
export const MAX_WATCHES = 10;

export class WatchError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

function must<T>(r: { data: T; error: { message: string } | null }, what: string): T {
  if (r.error) throw new Error(`Supabase ${what} failed: ${r.error.message}`);
  return r.data;
}

/** The watcher id from the cookie. With create, makes one (row + cookie) if there is none or it's unknown. */
export async function watcherId(create: boolean): Promise<string | null> {
  const jar = await cookies();
  const id = jar.get(COOKIE)?.value;
  if (id && /^[0-9a-f-]{36}$/.test(id)) {
    const found = must(await db().from("watchers").select("id").eq("id", id).maybeSingle(), "read watcher");
    if (found) return id;
  }
  if (!create) return null;
  const fresh = randomUUID();
  must(await db().from("watchers").insert({ id: fresh }), "create watcher");
  jar.set(COOKIE, fresh, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 400 });
  return fresh;
}

/** What we keep about a token between checks. */
export function stateOf(c: Check, prev: WatchState | null): WatchState {
  return nextState(prev, {
    symbol: c.metrics.symbol,
    level: c.risk.verdict.level,
    headline: c.risk.verdict.headline,
    top10: c.metrics.top10ExLpPct,
    sellPct: c.risk.lastHourSellPct,
    poolUsd: c.metrics.liquidityUsd,
    holderTrend: c.metrics.holderTrend7dPct,
  });
}

export interface WatchItem { token: string; symbol: string | null; rules: Rules; level: string | null; headline: string | null }

export async function listWatches(watcher: string) {
  const rows = must(await db().from("watches").select("token, symbol, rules, last_state").eq("watcher_id", watcher).order("created_at"), "list watches");
  const w = must(await db().from("watchers").select("telegram_chat_id, wallet").eq("id", watcher).maybeSingle(), "read watcher");
  const push = must(await db().from("push_subscriptions").select("id").eq("watcher_id", watcher), "read push subscriptions");
  return {
    watches: (rows ?? []).map((r): WatchItem => ({
      token: r.token, symbol: r.symbol, rules: rulesFrom(r.rules),
      level: (r.last_state as WatchState | null)?.level ?? null, headline: (r.last_state as WatchState | null)?.headline ?? null,
    })),
    telegram: !!w?.telegram_chat_id,
    pushDevices: push?.length ?? 0,
  };
}

export async function addWatch(watcher: string, token: string) {
  if (!isSolanaAddress(token)) throw new WatchError("Not a Solana token address.", 400);
  const supa = db();
  const count = await supa.from("watches").select("id", { count: "exact", head: true }).eq("watcher_id", watcher);
  if (count.error || count.count == null) throw new Error("Supabase count watches failed");
  const exists = must(await supa.from("watches").select("id").eq("watcher_id", watcher).eq("token", token).maybeSingle(), "read watch");
  if (exists) return;
  if (count.count >= MAX_WATCHES) throw new WatchError(`You can watch up to ${MAX_WATCHES} tokens. Remove one first.`, 429);
  const check = await todaysCheck(token); // throws ReadingError for unknown tokens: nothing to watch
  must(await supa.from("watches").insert({
    watcher_id: watcher, token, symbol: check.metrics.symbol, rules: DEFAULT_RULES, last_state: stateOf(check, null),
  }), "add watch");
}

export async function removeWatch(watcher: string, token: string) {
  must(await db().from("watches").delete().eq("watcher_id", watcher).eq("token", token), "remove watch");
}

export async function setRules(watcher: string, token: string, rules: unknown) {
  must(await db().from("watches").update({ rules: rulesFrom(rules) }).eq("watcher_id", watcher).eq("token", token), "set rules");
}

export async function savePushSubscription(watcher: string, sub: { endpoint?: string; keys?: { p256dh?: string; auth?: string } }) {
  if (!sub.endpoint?.startsWith("https://") || !sub.keys?.p256dh || !sub.keys?.auth) throw new WatchError("Bad subscription.", 400);
  const supa = db();
  const n = await supa.from("push_subscriptions").select("id", { count: "exact", head: true }).eq("watcher_id", watcher);
  if (n.error || n.count == null) throw new Error("Supabase count subscriptions failed");
  if (n.count >= 5) throw new WatchError("Too many browsers on this watch list.", 429);
  must(await supa.from("push_subscriptions").upsert(
    { watcher_id: watcher, endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } },
    { onConflict: "endpoint" },
  ), "save subscription");
}

export async function removePushSubscription(watcher: string, endpoint: string) {
  must(await db().from("push_subscriptions").delete().eq("watcher_id", watcher).eq("endpoint", endpoint), "remove subscription");
}

/** A one-time link that connects a Telegram chat to this watcher (t.me/<bot>?start=<token>). */
export async function telegramLink(watcher: string): Promise<string> {
  const bot = process.env.TELEGRAM_BOT_USERNAME;
  if (!bot || !process.env.TELEGRAM_BOT_TOKEN) throw new WatchError("Telegram alerts aren't set up on this server yet.", 503);
  const token = randomBytes(12).toString("base64url");
  must(await db().from("watchers").update({ link_token: token }).eq("id", watcher), "save link token");
  return `https://t.me/${bot}?start=${token}`;
}
