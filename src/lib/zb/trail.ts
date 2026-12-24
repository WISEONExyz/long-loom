// Decides whether public BNB Chain transactions prove a money loop (rule A) or a link between two tokens (rule B).
// Pure: it's given transactions already fetched, and never guesses. Rules: UPDATE.md, Phase 2.
import { KNOWN_WALLETS } from "./knownWallets";

export type Position = { block: number; index: number };
export type BnbTx = Position & {
  hash: string;
  from: string;
  to: string | null;
  wei: bigint;
  /** No call data: a plain BNB transfer */
  plain: boolean;
  ok: boolean;
  /** Contract created by this transaction, from its receipt */
  created: string | null;
};
export type Pool = {
  token: string;
  /** null when unknown: such a pool can show a drain but never complete a loop */
  openedBy: string | null;
  at: Position;
  coin: "BNB" | "USDT";
  /** Base coin put in when it opened, and what is there now (18 decimals) */
  put: bigint;
  left: bigint;
};
export type Loop = {
  /** Only `drained-loop` is a warning. An honest developer can fund a token and take money out. */
  state: "drained-loop" | "open-loop" | "none";
  creator: string | null;
  mainWallet: string | null;
  middleWallet: string | null;
  drained: boolean;
  inWei: bigint;
  backWei: bigint;
  proof: string[];
};
export type Link = { linked: boolean; how: "same-main-wallet" | "direct-transfer" | null; wallet: string | null; wei: bigint; proof: string[] };

const BNB = BigInt(10) ** BigInt(18);
/** Smaller transfers are ignored: lookalike addresses send specks to fake a connection */
export const MIN_TRANSFER_WEI = BNB / BigInt(100);
export const MIN_LINK_WEI = BNB;
/** "Close to empty" is our own limit: under 1% of what was put in */
export const DRAINED_BELOW_PCT = BigInt(1);

const before = (a: Position, b: Position) => a.block < b.block || (a.block === b.block && a.index < b.index);
const total = (list: BnbTx[]) => list.reduce((sum, t) => sum + t.wei, BigInt(0));
const lower = (s: string) => s.toLowerCase();

/** Confirmed transactions only, each once, with addresses in one case so whole addresses can be compared. */
function usable(txs: BnbTx[]): BnbTx[] {
  const byHash = new Map<string, BnbTx>();
  for (const t of txs) if (t.ok) byHash.set(lower(t.hash), { ...t, hash: lower(t.hash), from: lower(t.from), to: t.to && lower(t.to), created: t.created && lower(t.created) });
  return [...byHash.values()];
}

type Transfer = BnbTx & { to: string };
const isTransfer = (t: BnbTx): t is Transfer =>
  t.plain && t.to !== null && t.to !== t.from && t.wei >= MIN_TRANSFER_WEI && !KNOWN_WALLETS.has(t.from) && !KNOWN_WALLETS.has(t.to);

const findLaunch = (token: string, txs: BnbTx[]) => txs.find((t) => t.created === lower(token) && !KNOWN_WALLETS.has(t.from)) ?? null;

/** Rule A: main wallet → creator (directly or through one wallet) → launch → back to the same main wallet. */
export function findLoop(token: string, allTxs: BnbTx[], pool: Pool | null): Loop {
  const txs = usable(allTxs);
  const launch = findLaunch(token, txs);
  const ownPool = pool && lower(pool.token) === lower(token) ? pool : null;
  const drained = ownPool !== null && ownPool.put > BigInt(0) && ownPool.left * BigInt(100) < ownPool.put * DRAINED_BELOW_PCT;
  const none: Loop = { state: "none", creator: launch?.from ?? null, mainWallet: null, middleWallet: null, drained, inWei: BigInt(0), backWei: BigInt(0), proof: [] };
  // A pool someone else opened says nothing about the creator, so it can't complete a loop
  if (!launch || !ownPool || ownPool.openedBy === null || lower(ownPool.openedBy) !== launch.from) return none;

  const creator = launch.from;
  const transfers = txs.filter(isTransfer);
  const early = transfers.filter((t) => before(t, ownPool.at));
  const toCreator = early.filter((t) => t.to === creator);
  const paidBack = transfers.filter((t) => t.from === creator && before(launch, t));

  let best: Loop = none;
  for (const main of new Set(paidBack.map((t) => t.to))) {
    const direct = toCreator.filter((t) => t.from === main);
    let inWei = total(direct), middleWallet: string | null = null;
    const used = [...direct];
    for (const middle of new Set(toCreator.map((t) => t.from))) {
      if (middle === main) continue;
      const first = early.filter((t) => t.from === main && t.to === middle);
      const second = toCreator.filter((t) => t.from === middle && first.some((f) => before(f, t)));
      if (!second.length) continue;
      const reached = first.filter((f) => second.some((t) => before(f, t)));
      // Only what the main wallet put in can have come from it
      const through = total(reached) < total(second) ? total(reached) : total(second);
      inWei += through;
      middleWallet ??= middle;
      used.push(...reached, ...second);
    }
    const back = paidBack.filter((t) => t.to === main), backWei = total(back);
    if (inWei === BigInt(0) || backWei < inWei || backWei <= best.backWei) continue;
    best = {
      state: drained ? "drained-loop" : "open-loop",
      creator, mainWallet: main, middleWallet, drained, inWei, backWei,
      proof: [...used, launch, ...back].sort((a, b) => (before(a, b) ? -1 : 1)).map((t) => t.hash),
    };
  }
  return best;
}

type Side = { token: string; pool: Pool | null };

/** Rule B: both tokens have a drained loop with the same main wallet, or one creator sent the other 1 BNB or more. */
export function findLink(a: Side, b: Side, allTxs: BnbTx[]): Link {
  const no: Link = { linked: false, how: null, wallet: null, wei: BigInt(0), proof: [] };
  if (lower(a.token) === lower(b.token)) return no;

  const [loopA, loopB] = [a, b].map((s) => findLoop(s.token, allTxs, s.pool));
  if (loopA.state === "drained-loop" && loopB.state === "drained-loop" && loopA.mainWallet === loopB.mainWallet) {
    return { linked: true, how: "same-main-wallet", wallet: loopA.mainWallet, wei: BigInt(0), proof: [...new Set([...loopA.proof, ...loopB.proof])] };
  }

  const txs = usable(allTxs);
  const [launchA, launchB] = [findLaunch(a.token, txs), findLaunch(b.token, txs)];
  if (!launchA || !launchB) return no;
  const sent = txs.filter(isTransfer)
    .filter((t) => t.wei >= MIN_LINK_WEI && ((t.from === launchA.from && t.to === launchB.from) || (t.from === launchB.from && t.to === launchA.from)))
    .sort((x, y) => (x.wei > y.wei ? -1 : 1))[0];
  return sent ? { linked: true, how: "direct-transfer", wallet: sent.from, wei: sent.wei, proof: [launchA.hash, launchB.hash, sent.hash] } : no;
}

/** Cut, not rounded, to 2 decimals: never overstates an amount. */
export function formatBnb(wei: bigint): string {
  const cents = wei / (BNB / BigInt(100));
  return `${cents / BigInt(100)}.${(cents % BigInt(100)).toString().padStart(2, "0")} BNB`;
}

/** Plain words about transactions, never about people. */
export function describeLoop(loop: Loop): string {
  const moved = `The wallet that created this token sent ${formatBnb(loop.backWei)} back to the wallet that funded it.`;
  if (loop.state === "drained-loop") return `Drained. ${moved}`;
  if (loop.state === "open-loop") return `Money loop, pool still open. ${moved}`;
  return loop.drained ? "Drained. No creator loop found." : "No creator loop found.";
}
