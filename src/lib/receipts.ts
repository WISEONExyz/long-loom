import "server-only";
import { cluster } from "./solana";
import { db } from "./supabase";

// Lists of sealed receipts. Everything here is public anyway (it's on-chain); the wallet filter is just a view.

export interface ReceiptItem {
  asset: string;
  token: string;
  symbol: string | null;
  date: string;
  verdict: string | null;
  caller: string | null;
  sealer: string | null;
  sealedAt: string;
}

type MintRow = { asset: string; token: string; date: string; verdict: string | null; caller: string | null; sealer: string | null; source_hash: string | null; sent_at: string | null; created_at: string };
const COLS = "asset, token, date, verdict, caller, sealer, source_hash, sent_at, created_at";

/** Symbols come from the CoinGecko snapshot each seal points to (source_hash), so mints needs no symbol column. */
async function withSymbols(rows: MintRow[]): Promise<ReceiptItem[]> {
  const hashes = [...new Set(rows.map((r) => r.source_hash).filter((h): h is string => !!h))];
  const symbols = new Map<string, string>();
  if (hashes.length) {
    const s = await db().from("snapshots").select("source_hash, symbol:raw->token->data->attributes->>symbol").in("source_hash", hashes);
    if (s.error) console.error("receipts: symbols failed", s.error.message);
    for (const x of (s.data ?? []) as unknown as { source_hash: string; symbol: string | null }[]) if (x.symbol) symbols.set(x.source_hash, x.symbol);
  }
  return rows.map((r) => ({
    asset: r.asset, token: r.token, date: r.date, verdict: r.verdict, caller: r.caller, sealer: r.sealer,
    symbol: r.source_hash ? symbols.get(r.source_hash) ?? null : null,
    sealedAt: r.sent_at ?? r.created_at,
  }));
}

function minted() {
  return db().from("mints").select(COLS).eq("status", "minted").eq("cluster", cluster()).not("asset", "is", null);
}

export async function latestSeals(limit = 12, verdict?: string, olderThanHours?: number): Promise<ReceiptItem[]> {
  let q = minted();
  if (verdict) q = q.eq("verdict", verdict);
  if (olderThanHours) q = q.lte("created_at", new Date(Date.now() - olderThanHours * 3_600_000).toISOString());
  const r = await q.order("created_at", { ascending: false }).limit(limit);
  if (r.error) throw new Error(`Supabase latest seals failed: ${r.error.message}`);
  return withSymbols(r.data as MintRow[]);
}

export async function myReceipts(wallet: string) {
  const supa = db();
  const [sealed, wit] = await Promise.all([
    minted().eq("sealer", wallet).order("created_at", { ascending: false }).limit(50),
    supa.from("witnesses").select("asset, created_at").eq("wallet", wallet).order("created_at", { ascending: false }).limit(50),
  ]);
  if (sealed.error) throw new Error(`Supabase sealed-by failed: ${sealed.error.message}`);
  if (wit.error) throw new Error(`Supabase witnessed-by failed: ${wit.error.message}`);

  const witAssets = (wit.data ?? []).map((w) => w.asset as string);
  const witRows = witAssets.length ? await minted().in("asset", witAssets) : { data: [], error: null };
  if (witRows.error) throw new Error(`Supabase witnessed receipts failed: ${witRows.error.message}`);

  const sealedItems = await withSymbols(sealed.data as MintRow[]);
  const witnessed = await withSymbols(witRows.data as MintRow[]);
  const callers = new Map<string, number>();
  for (const s of sealedItems) if (s.caller) callers.set(s.caller, (callers.get(s.caller) ?? 0) + 1);
  return {
    sealed: sealedItems,
    witnessed,
    callers: [...callers].map(([caller, count]) => ({ caller, count })).sort((a, b) => b.count - a.count),
  };
}
