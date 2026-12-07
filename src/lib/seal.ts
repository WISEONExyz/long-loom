import "server-only";
import { createHash } from "node:crypto";
import { weave } from "./cloth";
import { freeze, utcDay } from "./cloth/recipe";
import { getTokenMetrics } from "./coingecko";
import { siteUrl } from "./png";
import { assetExists, cluster, explorerUrl, mintCloth, MintFailed, signatureExpired } from "./solana";
import { db } from "./supabase";

// "Sealing" = minting today's reading of a token as an immutable on-chain record.
// Guards, in order: per-IP rate limit → global daily cap → one seal per token per UTC day.

const IP_LIMIT_PER_HOUR = Number(process.env.MINT_IP_LIMIT_PER_HOUR ?? 5);
const DAILY_CAP = Number(process.env.MINT_DAILY_CAP ?? 150);

export type SealState =
  | { state: "sealed"; asset: string; explorer: string; image: string; owner: string | null; sealedAt: string }
  | { state: "in_progress" }
  | { state: "open" };

// Supabase returns errors instead of throwing. Never treat a failed query as "no row":
// that would show "open" for a token that is already sealed, or hide a broken database.
type DbResult<T> = { data: T; error: { code?: string; message: string } | null };
function must<T>(r: DbResult<T>, what: string): T {
  if (r.error) throw new Error(`Supabase ${what} failed: ${r.error.code ?? ""} ${r.error.message}`);
  return r.data;
}

type Row = { id: number; status: string; asset: string | null; signature: string | null; owner: string | null; created_at: string; sent_at: string | null };

const sealedView = (r: Row): SealState => ({
  state: "sealed",
  asset: r.asset!,
  explorer: explorerUrl(r.asset!),
  image: `${siteUrl()}/api/cloth/${r.asset}`,
  owner: r.owner,
  sealedAt: r.sent_at ?? r.created_at,
});

/**
 * A 'sent' row means the tx was sent but confirmation wasn't seen. Never delete it blindly:
 * check the chain. Exists → minted. Gone and blockhash expired → release. Otherwise → still in progress.
 */
async function reconcile(r: Row): Promise<SealState> {
  const supa = db();
  if (r.status === "minted" && r.asset) return sealedView(r);
  if (r.status === "sent" && r.asset) {
    if (await assetExists(r.asset)) {
      must(await supa.from("mints").update({ status: "minted" }).eq("id", r.id), "mark minted");
      return sealedView({ ...r, status: "minted" });
    }
    if (await signatureExpired(r.sent_at ?? r.created_at)) {
      must(await supa.from("mints").delete().eq("id", r.id).eq("status", "sent"), "release expired claim");
      return { state: "open" };
    }
    return { state: "in_progress" };
  }
  // 'pending' rows older than 3 minutes are abandoned claims (server crashed before sending)
  if (r.status === "pending" && Date.now() - new Date(r.created_at).getTime() > 180_000) {
    must(await supa.from("mints").delete().eq("id", r.id).eq("status", "pending"), "release abandoned claim");
    return { state: "open" };
  }
  return { state: "in_progress" };
}

export async function todaysSeal(token: string): Promise<SealState> {
  const data = must(
    await db()
      .from("mints")
      .select("id, status, asset, signature, owner, created_at, sent_at")
      .eq("token", token).eq("date", utcDay()).eq("cluster", cluster())
      .maybeSingle<Row>(),
    "read today's seal",
  );
  return data ? reconcile(data) : { state: "open" };
}

export class SealError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

const ipHash = (ip: string) =>
  createHash("sha256").update(`${process.env.IP_HASH_SALT ?? "kente"}:${ip}`).digest("hex").slice(0, 32);

export async function seal(token: string, owner: string | undefined, ip: string): Promise<SealState> {
  const supa = db();
  const date = utcDay();
  const net = cluster();

  // Already sealed today? Show it — never a dead end.
  const existing = await todaysSeal(token);
  if (existing.state !== "open") return existing;

  // 1. per-IP rate limit
  const hash = ipHash(ip);
  const hourAgo = new Date(Date.now() - 3_600_000).toISOString();
  const attempts = await supa.from("mint_attempts").select("id", { count: "exact", head: true }).eq("ip_hash", hash).gte("created_at", hourAgo);
  must(attempts, "count IP attempts");
  if ((attempts.count ?? 0) >= IP_LIMIT_PER_HOUR) throw new SealError("You've sealed a lot this hour. Try again later.", 429);
  must(await supa.from("mint_attempts").insert({ ip_hash: hash }), "record IP attempt");

  // 2. global daily cap (bounds sponsor spend no matter how many tokens are pasted)
  const todays = await supa.from("mints").select("id", { count: "exact", head: true }).eq("date", date).eq("cluster", net);
  must(todays, "count today's seals");
  if ((todays.count ?? 0) >= DAILY_CAP) throw new SealError("Today's loom is full. Come back tomorrow (UTC).", 429);

  // 3. claim today's slot — unique (token, date, cluster) means only one request wins
  const claim = await supa.from("mints").insert({ token, date, cluster: net, owner: owner ?? null }).select("id").single();
  // 23505 = unique violation: another request claimed this token today. Anything else is a real failure.
  if (claim.error?.code === "23505") return todaysSeal(token);
  const claimed = must(claim, "claim today's slot");
  if (!claimed) throw new Error("Supabase claim returned no row");
  const id = claimed.id as number;

  // Set as soon as the transaction is sent. From then on the claim is never released here,
  // even if our database write fails: the tx may land, and reconcile() checks the chain.
  let sent: { asset: string; signature: string; sentAt: string; sourceHash: string } | null = null;

  try {
    const { metrics, source } = await getTokenMetrics(token);
    const recipe = freeze(metrics, date, source);
    must(await supa.from("snapshots").upsert({ source_hash: source.hash, token, fetched_at: source.fetchedAt, raw: source.raw }), "store snapshot");
    const { reading } = weave(recipe.metrics, date);

    await mintCloth(
      recipe,
      { owner, name: `${recipe.metrics.symbol} · ${reading.twi}`, siteUrl: siteUrl() },
      async (asset, signature) => {
        sent = { asset, signature, sentAt: new Date().toISOString(), sourceHash: source.hash };
        // Don't throw here: the tx is already on its way. Log, and the final update below retries.
        const r = await supa.from("mints").update({ status: "sent", asset, signature, source_hash: source.hash, sent_at: sent.sentAt }).eq("id", id);
        if (r.error) console.error("seal: couldn't record sent tx", id, signature, r.error);
      },
    );
    // Write every field again, so the row is complete even if the 'sent' update above failed.
    const s = sent!;
    must(
      await supa.from("mints").update({ status: "minted", asset: s.asset, signature: s.signature, source_hash: source.hash, sent_at: s.sentAt }).eq("id", id),
      "mark minted",
    );
    return todaysSeal(token);
  } catch (e) {
    if (!sent || e instanceof MintFailed) {
      // never sent, or definitely failed on-chain → safe to release the slot
      console.error("seal failed", e);
      const del = await supa.from("mints").delete().eq("id", id);
      if (del.error) console.error("seal: couldn't release claim", id, del.error);
      throw new SealError("Couldn't seal right now. Please try again.", 502);
    }
    // sent but unconfirmed (or our DB write failed) → keep the row; reconcile() decides later.
    // Make sure the row carries the asset, so reconcile() can check the chain.
    const s = sent as { asset: string; signature: string; sentAt: string; sourceHash: string };
    const r = await supa.from("mints").update({ status: "sent", asset: s.asset, signature: s.signature, source_hash: s.sourceHash, sent_at: s.sentAt }).eq("id", id).neq("status", "minted");
    if (r.error) console.error("seal: couldn't record sent tx", id, s.signature, r.error);
    console.warn("seal confirmation pending", e);
    return { state: "in_progress" };
  }
}
