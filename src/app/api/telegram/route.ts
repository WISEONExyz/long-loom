import { timingSafeEqual } from "node:crypto";
import { findAddress } from "@/lib/address";
import { sendTelegram } from "@/lib/alerts";
import { todaysCheck } from "@/lib/check";
import { siteUrl } from "@/lib/png";
import { db } from "@/lib/supabase";
import { ReadingError } from "@/lib/today";

// Telegram bot webhook. Set it once with:
//   https://api.telegram.org/bot<TOKEN>/setWebhook?url=<SITE_URL>/api/telegram&secret_token=<TELEGRAM_WEBHOOK_SECRET>
// - "/start <linkToken>" (from the Watch page's Connect button) links this chat to a watch list for alerts
// - "/check <address>", or any message with a Solana address, gets the verdict, the card and a link
// Per-chat limits: 5 replies a minute, 40 an hour.

type Update = { message?: { chat: { id: number; type: string }; from?: { is_bot?: boolean }; text?: string; message_id: number } };

const ATTRIBUTION = "Data by Coingecko API";
const SYM = { "High risk": "✕", Caution: "!", "Lower risk": "✓" } as const;

function authorised(req: Request) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  const got = req.headers.get("x-telegram-bot-api-secret-token") ?? "";
  return !!secret && got.length === secret.length && timingSafeEqual(Buffer.from(got), Buffer.from(secret));
}

async function allowed(chat: number): Promise<boolean> {
  const supa = db();
  const since = (ms: number) => new Date(Date.now() - ms).toISOString();
  const [min, hour] = await Promise.all([
    supa.from("bot_replies").select("id", { count: "exact", head: true }).eq("chat_id", chat).gte("created_at", since(60_000)),
    supa.from("bot_replies").select("id", { count: "exact", head: true }).eq("chat_id", chat).gte("created_at", since(3_600_000)),
  ]);
  if (min.count == null || hour.count == null) return false;
  if (min.count >= 5 || hour.count >= 40) return false;
  await supa.from("bot_replies").insert({ chat_id: chat });
  return true;
}

export async function POST(req: Request) {
  if (!authorised(req)) return new Response("Unauthorized", { status: 401 });
  const update = (await req.json().catch(() => ({}))) as Update;
  const msg = update.message;
  if (!msg?.text || msg.from?.is_bot) return Response.json({ ok: true });
  const chat = msg.chat.id;
  const text = msg.text.trim();

  try {
    // Link a chat to a watch list
    const start = text.match(/^\/start(?:@\w+)?(?:\s+([A-Za-z0-9_-]{8,64}))?$/);
    if (start) {
      if (start[1] && msg.chat.type === "private") {
        const { data } = await db().from("watchers").update({ telegram_chat_id: chat, link_token: null }).eq("link_token", start[1]).select("id");
        await sendTelegram(chat, data?.length
          ? "Connected. Long Loom will message you here when a token you watch changes. Manage alerts on the Watch page."
          : "That link has expired. Press Connect on the Watch page again.");
      } else {
        await sendTelegram(chat, "Send me a Solana token address (or /check <address>) and I'll reply with Long Loom's verdict. Add me to a group to check every address someone drops.");
      }
      return Response.json({ ok: true });
    }

    // Check an address
    const isCommand = /^\/check(?:@\w+)?\b/.test(text);
    const address = findAddress(text.replace(/^\/check(?:@\w+)?/, ""));
    if (!address) {
      if (isCommand) await sendTelegram(chat, "Send /check followed by a Solana token address.");
      return Response.json({ ok: true });
    }
    if (!(await allowed(chat))) return Response.json({ ok: true });

    const site = siteUrl();
    const link = `${site}/oracle/${address}`;
    let c;
    try {
      c = await todaysCheck(address);
    } catch (e) {
      if (e instanceof ReadingError && e.problem !== "unavailable") {
        if (isCommand) await sendTelegram(chat, "CoinGecko has no market data for that address. Is it a token's mint address?", { reply_to_message_id: msg.message_id });
        return Response.json({ ok: true });
      }
      throw e;
    }
    const v = c.risk.verdict;
    const caption = [
      `${SYM[v.level]} ${c.metrics.symbol}: ${v.level}`,
      `${v.headline}.`,
      c.metrics.top10ExLpPct == null ? "Who holds it: not enough data." : `Top 10 wallets hold ${c.metrics.top10ExLpPct.toFixed(1)}% (not counting the pool).`,
      c.risk.dumpRisk ? `Top 5 wallets hold ${c.risk.dumpRisk.ratio.toFixed(1)}× what the pool can pay.` : null,
      `We can't see wallets controlled by the same person. Not advice.`,
      link,
      "",
      ATTRIBUTION,
    ].filter((l) => l !== null).join("\n");

    // Telegram fetches the card image itself, so it needs a public https URL (not localhost).
    const bot = process.env.TELEGRAM_BOT_TOKEN;
    if (site.startsWith("https://") && bot) {
      const r = await fetch(`https://api.telegram.org/bot${bot}/sendPhoto`, {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ chat_id: chat, photo: `${site}/api/preview/${address}`, caption, reply_to_message_id: msg.message_id }),
      }).catch(() => null);
      if (r?.ok) return Response.json({ ok: true });
    }
    await sendTelegram(chat, caption, { reply_to_message_id: msg.message_id });
  } catch (e) {
    console.error("telegram webhook failed", e);
  }
  return Response.json({ ok: true }); // always 200, or Telegram retries the update
}
