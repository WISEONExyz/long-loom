import "server-only";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import bs58 from "bs58";
import { isSolanaAddress } from "./address";
import { todaysCheck } from "./check";
import { weave } from "./cloth";
import { freeze, fromAttributes, toAttributes, utcDay } from "./cloth/recipe";
import { hashRaw } from "./coingecko";
import { siteUrl } from "./png";
import { cleanCaller, cleanCallerLink, recipeHash, sealMessage, verifySignature } from "./sealMessage";
import { assetExists, cluster, explorerUrl, mintCloth, MintFailed, SEAL_TX_LIMIT, sealTxSize, signatureExpired } from "./solana";
import { db } from "./supabase";

// "Sealing" = a wallet signs today's reading; the sponsor mints it as an immutable on-chain receipt.
// prepare: guards (per-IP, per-wallet, daily cap) → freeze the recipe → the message to sign.
// submit:  verify the signature → claim (token, day) → send → confirm → reconcile. One seal per token per UTC day.

const IP_LIMIT_PER_HOUR = Number(process.env.MINT_IP_LIMIT_PER_HOUR ?? 5);
const DAILY_CAP = Number(process.env.MINT_DAILY_CAP ?? 150);
const WALLET_SEALS_PER_DAY = 5;
const CLAIM_TTL_MS = 10 * 60_000;

export type SealState =
  | { state: "sealed"; asset: string; explorer: string; image: string; owner: string | null; sealer: string | null; caller: string | null; sealedAt: string }
  | { state: "in_progress" }
  | { state: "open" };

// Supabase returns errors instead of throwing. Never treat a failed query as "no row":
// that would show "open" for a token that is already sealed, or hide a broken database.
type DbResult<T> = { data: T; error: { code?: string; message: string } | null };
function must<T>(r: DbResult<T>, what: string): T {
  if (r.error) throw new Error(`Supabase ${what} failed: ${r.error.code ?? ""} ${r.error.message}`);
  return r.data;
}

/** Count queries (head: true) can come back with no error AND no count, e.g. for a missing table. Never read that as 0. */
function countOf(r: { count: number | null; error: { code?: string; message: string } | null }, what: string): number {
  if (r.error || r.count == null) throw new Error(`Supabase ${what} failed: ${r.error?.message ?? "no count returned"}`);
  return r.count;
}

type Row = {
  id: number; status: string; asset: string | null; signature: string | null; owner: string | null;
  sealer: string | null; caller: string | null; created_at: string; sent_at: string | null;
};

const sealedView = (r: Row): SealState => ({
  state: "sealed",
  asset: r.asset!,
  explorer: explorerUrl(r.asset!),
  image: `${siteUrl()}/api/cloth/${r.asset}`,
  owner: r.owner,
  sealer: r.sealer,
  caller: r.caller,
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
      .select("id, status, asset, signature, owner, sealer, caller, created_at, sent_at")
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

type Attr = { key: string; value: string };

export type Prepared =
  | { claimId: string; message: string }
  | { alreadySealed: { asset: string; receiptUrl: string } }
  | { inProgress: true };

/** Step 1: check the guards, freeze today's recipe and return the exact message the wallet signs. */
export async function prepareSeal(
  input: { token: string; sealer: string; caller?: string; callerLink?: string },
  ip: string,
): Promise<Prepared> {
  const { token, sealer } = input;
  if (!isSolanaAddress(token) || !isSolanaAddress(sealer)) throw new SealError("Not a valid Solana address.", 400);
  const caller = cleanCaller(input.caller);
  if (caller === false) throw new SealError("Caller handle: letters, numbers and _ only, up to 15 characters.", 400);
  const callerLink = cleanCallerLink(input.callerLink);
  if (callerLink === false) throw new SealError("Post link: paste an x.com, twitter.com or t.me post link.", 400);

  const existing = await todaysSeal(token);
  if (existing.state === "sealed") return { alreadySealed: { asset: existing.asset, receiptUrl: `/cloth/${existing.asset}` } };
  if (existing.state === "in_progress") return { inProgress: true };

  const supa = db();
  const date = utcDay();
  const net = cluster();

  // per-IP rate limit
  const hash = ipHash(ip);
  const hourAgo = new Date(Date.now() - 3_600_000).toISOString();
  const attempts = await supa.from("mint_attempts").select("id", { count: "exact", head: true }).eq("ip_hash", hash).gte("created_at", hourAgo);
  if (countOf(attempts, "count IP attempts") >= IP_LIMIT_PER_HOUR) throw new SealError("You've sealed a lot this hour. Try again later.", 429);
  must(await supa.from("mint_attempts").insert({ ip_hash: hash }), "record IP attempt");

  // per-wallet limit
  const mine = await supa.from("mints").select("id", { count: "exact", head: true }).eq("sealer", sealer).eq("date", date).eq("cluster", net);
  if (countOf(mine, "count wallet seals") >= WALLET_SEALS_PER_DAY)
    throw new SealError(`One wallet can seal ${WALLET_SEALS_PER_DAY} readings a day. Come back tomorrow (UTC).`, 429);

  // global daily cap (bounds sponsor spend no matter how many tokens are pasted)
  const todays = await supa.from("mints").select("id", { count: "exact", head: true }).eq("date", date).eq("cluster", net);
  if (countOf(todays, "count today's seals") >= DAILY_CAP) throw new SealError("Today's loom is full. Come back tomorrow (UTC).", 429);

  // Freeze today's reading. Seals use live data only, never the stale fallback.
  const check = await todaysCheck(token);
  if (check.stale || !check.fetchedAt)
    throw new SealError("CoinGecko isn't answering right now, so we can't seal live data. Try again in a minute.", 503);
  const sourceHash = hashRaw(check.raw);
  must(await supa.from("snapshots").upsert({ source_hash: sourceHash, token, fetched_at: check.fetchedAt, raw: check.raw }), "store snapshot");
  const attrs: Attr[] = toAttributes(freeze(check.metrics, date, { fetchedAt: check.fetchedAt, hash: sourceHash }));

  const claimId = randomUUID();
  const nonce = bs58.encode(randomBytes(8)); // short: it is stored on-chain; replay is stopped by the claim row
  const rHash = recipeHash(attrs);
  const message = sealMessage({ token, date, recipeHash: rHash, caller, callerLink, nonce });

  // Refuse before anyone signs if the receipt couldn't fit one Solana transaction.
  const size = sealTxSize(fromAttributes(attrs), sealAttributes({ sealer, signature: "1".repeat(88), caller, callerLink, nonce }));
  if (size > SEAL_TX_LIMIT) throw new SealError("This receipt is too big to fit on Solana with that caller and link. Try a shorter link, or leave it out.", 400);
  must(
    await supa.from("seal_claims").insert({
      id: claimId, token, date, cluster: net, sealer, caller, caller_link: callerLink,
      recipe: attrs, recipe_hash: rHash, verdict: check.risk.verdict.level, message, ip_hash: hash,
    }),
    "store seal claim",
  );
  return { claimId, message };
}

/** Seal provenance stored next to the recipe. Empty fields are left out to save transaction space. */
function sealAttributes(s: { sealer: string; signature: string; caller: string | null; callerLink: string | null; nonce: string; seeker?: boolean }): Attr[] {
  const out: Attr[] = [{ key: "sealer", value: s.sealer }, { key: "sealerSig", value: s.signature }];
  if (s.caller) out.push({ key: "caller", value: s.caller });
  if (s.callerLink) out.push({ key: "callerLink", value: s.callerLink });
  if (s.seeker) out.push({ key: "seeker", value: "true" });
  out.push({ key: "nonce", value: s.nonce });
  return out;
}

type Claim = {
  id: string; token: string; date: string; cluster: string; sealer: string; caller: string | null; caller_link: string | null;
  recipe: Attr[]; recipe_hash: string; verdict: string | null; message: string; created_at: string; used_at: string | null;
};

/** Step 2: the wallet signed the message. Verify it, then the sponsor mints with the sealer as owner. */
export async function submitSeal(claimId: string, signature: string): Promise<SealState> {
  const supa = db();
  if (!/^[0-9a-f-]{36}$/.test(claimId)) throw new SealError("Unknown seal request. Start again.", 400);
  const claim = must(await supa.from("seal_claims").select("*").eq("id", claimId).maybeSingle<Claim>(), "read seal claim");
  if (!claim) throw new SealError("Unknown seal request. Start again.", 404);
  if (claim.used_at) throw new SealError("This signature was already used.", 409);
  if (Date.now() - Date.parse(claim.created_at) > CLAIM_TTL_MS || claim.date !== utcDay())
    throw new SealError("That request expired. Seal again to sign today's numbers.", 410);

  // The nonce is the message's last line (kept there rather than in its own column).
  const nonce = claim.message.match(/\nnonce: ([1-9A-HJ-NP-Za-km-z]{6,20})$/)?.[1];
  if (!nonce) throw new SealError("Unknown seal request. Start again.", 400);

  // Rebuild the message from what we stored, so the signature covers exactly this recipe and caller.
  const message = sealMessage({
    token: claim.token, date: claim.date, recipeHash: recipeHash(claim.recipe),
    caller: claim.caller, callerLink: claim.caller_link, nonce,
  });
  if (message !== claim.message || !verifySignature(message, signature, claim.sealer))
    throw new SealError("The signature doesn't match this wallet and message.", 401);

  // One use per signature
  const used = must(
    await supa.from("seal_claims").update({ used_at: new Date().toISOString() }).eq("id", claimId).is("used_at", null).select("id"),
    "use seal claim",
  );
  if (!used?.length) throw new SealError("This signature was already used.", 409);

  const existing = await todaysSeal(claim.token);
  if (existing.state !== "open") return existing; // someone sealed first: the receipt offers "Sign as witness"

  const recipe = fromAttributes(claim.recipe);
  if (recipeHash(toAttributes(recipe)) !== claim.recipe_hash) throw new Error("recipe round-trip mismatch");
  const extra = sealAttributes({ sealer: claim.sealer, signature, caller: claim.caller, callerLink: claim.caller_link, nonce });

  // claim today's slot — unique (token, date, cluster) means only one request wins
  const slot = await supa.from("mints").insert({
    token: claim.token, date: claim.date, cluster: claim.cluster, owner: claim.sealer, sealer: claim.sealer, sealer_sig: signature,
    caller: claim.caller, caller_link: claim.caller_link, verdict: claim.verdict, source_hash: recipe.sourceHash ?? null,
  }).select("id").single();
  // 23505 = unique violation: another request claimed this token today. Anything else is a real failure.
  if (slot.error?.code === "23505") return todaysSeal(claim.token);
  const slotRow = must(slot, "claim today's slot");
  if (!slotRow) throw new Error("Supabase claim returned no row");
  const id = slotRow.id as number;

  // Set as soon as the transaction is sent. From then on the claim is never released here,
  // even if our database write fails: the tx may land, and reconcile() checks the chain.
  let sent: { asset: string; signature: string; sentAt: string } | null = null;
  try {
    const { reading } = weave(recipe.metrics, recipe.date);
    await mintCloth(
      recipe,
      { owner: claim.sealer, name: `${recipe.metrics.symbol} · ${reading.twi}`, siteUrl: siteUrl(), extra },
      async (asset, txSig) => {
        sent = { asset, signature: txSig, sentAt: new Date().toISOString() };
        // Don't throw here: the tx is already on its way. Log, and the final update below retries.
        const r = await supa.from("mints").update({ status: "sent", asset, signature: txSig, sent_at: sent.sentAt }).eq("id", id);
        if (r.error) console.error("seal: couldn't record sent tx", id, txSig, r.error);
      },
    );
    const s = sent!;
    must(await supa.from("mints").update({ status: "minted", asset: s.asset, signature: s.signature, sent_at: s.sentAt }).eq("id", id), "mark minted");
    return todaysSeal(claim.token);
  } catch (e) {
    if (!sent || e instanceof MintFailed) {
      // never sent, or definitely failed on-chain → safe to release the slot
      console.error("seal failed", e);
      const del = await supa.from("mints").delete().eq("id", id);
      if (del.error) console.error("seal: couldn't release claim", id, del.error);
      throw new SealError("Couldn't seal right now. Please try again.", 502);
    }
    // sent but unconfirmed (or our DB write failed) → keep the row; reconcile() decides later.
    const s = sent as { asset: string; signature: string; sentAt: string };
    const r = await supa.from("mints").update({ status: "sent", asset: s.asset, signature: s.signature, sent_at: s.sentAt }).eq("id", id).neq("status", "minted");
    if (r.error) console.error("seal: couldn't record sent tx", id, s.signature, r.error);
    console.warn("seal confirmation pending", e);
    return { state: "in_progress" };
  }
}

/** The database side of a receipt (verdict at sealing time, when). null for assets we didn't seal. */
export async function receiptInfo(asset: string): Promise<{ verdict: string | null; sealedAt: string; token: string } | null> {
  const r = await db().from("mints").select("verdict, sent_at, created_at, token").eq("asset", asset).maybeSingle();
  if (r.error) throw new Error(`Supabase read receipt failed: ${r.error.message}`);
  if (!r.data) return null;
  return { verdict: r.data.verdict ?? null, sealedAt: r.data.sent_at ?? r.data.created_at, token: r.data.token };
}
