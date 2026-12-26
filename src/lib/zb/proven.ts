// What we can prove about a token, from links already checked against BNB Chain. Pure.
// The transactions are saved copies (scripts/zb/snapshot-trails.ts); confirmed transactions never change.
// Pools do change, so the page passes in fresh ones.
import chain from "./fixtures/chain.json";
import trails from "./fixtures/trails.json";
import { KNOWN_WALLETS } from "./knownWallets";
import { pairKey } from "./tips";
import { describeLoop, findLink, findLoop, formatBnb, type BnbTx, type Link, type Loop, type Pool } from "./trail";

export type KnownToken = { token: string; name: string; note?: string; credit?: { text: string }; poolAdd?: string; outside?: { hash: string; text: string } };

const caseOf = (id: string) => trails.cases.find((c) => c.id === id)!;
const [hero, doge, takeA, mst] = ["heroworld-2022", "npdoge3-2022", "take-a-2026", "mst-2026"].map(caseOf);
const takeB = trails.links.find((l) => l.id === "take-a-to-take-b")!;
const FAKE_TAKE = "Fake token using the Supertake name, according to user reports.";

export const KNOWN_TOKENS: KnownToken[] = [
  { token: hero.token, name: "HeroWorld", poolAdd: hero.poolAdd, credit: { text: hero.credit! } },
  { token: doge.token, name: "NewpolitonDoge", poolAdd: doge.poolAdd },
  { token: takeA.token, name: "Supertake (TAKE)", poolAdd: takeA.poolAdd, note: FAKE_TAKE },
  { token: takeB.tokenB!, name: "Supertake (TAKE)", note: FAKE_TAKE },
  { token: mst.token, name: "MST", outside: { hash: mst.drain!, text: "On 7 Dec 2026 an outside wallet took most of the pool in one transaction. It isn't the wallet that created the token." } },
].map((t) => ({ ...t, token: t.token.toLowerCase() }));

export const SNAPSHOT_AT = chain.takenAt;
export const MST_PAIR = mst.pool!.pair;
const TXS: BnbTx[] = chain.txs.map((t) => ({ ...t, wei: BigInt(t.wei) }));

/** The launch we already hold for a known token, so checking it doesn't need a search through old blocks. */
export function savedLaunch(token: string): { hash: string; from: string } | null {
  const t = TXS.find((x) => x.ok && x.created === token.toLowerCase());
  return t ? { hash: t.hash, from: t.from } : null;
}

/** "79.030117" to its 18-decimal integer */
const units = (v: string) => { const [a, b = ""] = v.split("."); return BigInt(a + b.padEnd(18, "0").slice(0, 18)); };

/** Every known pool as we last saved it, by token. */
export function savedPools(): Map<string, Pool> {
  const pools = Object.values(chain.pools).map((p): Pool => ({ ...p, coin: p.coin as Pool["coin"], put: BigInt(p.put), left: BigInt(p.left) }));
  // Nobody's creator opened MST's pool in a transaction we hold, so compare with what it held just before the attack
  pools.push({ token: mst.token, openedBy: null, at: { block: mst.pool!.openedBlock, index: 0 }, coin: "USDT", put: units(mst.pool!.usdtBeforeAttack), left: units(mst.pool!.usdtOn24Dec) });
  return new Map(pools.map((p) => [p.token.toLowerCase(), p]));
}

export type Step = { hash: string; text: string };
export type Findings = {
  known: KnownToken | null;
  loop: Loop;
  steps: Step[];
  links: (Link & { other: KnownToken; text: string })[];
  /** Other drained tokens with this token's creator or main wallet behind them */
  repeats: KnownToken[];
  headline: string;
};

const plural = (n: number) => `${n} drained token${n === 1 ? "" : "s"}`;

function stepsOf(loop: Loop): Step[] {
  const who = (a: string | null) => (a === loop.mainWallet ? "the main wallet" : a === loop.creator ? "the creator" : a === loop.middleWallet ? "a middle wallet" : a ?? "");
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  return loop.proof.map((hash) => {
    const t = TXS.find((x) => x.hash === hash)!;
    if (t.created) return { hash, text: "The creator launched the token" };
    return { hash, text: `${cap(who(t.from))} sent ${formatBnb(t.wei)} ${t.from === loop.creator ? "back " : ""}to ${who(t.to)}` };
  });
}

/** `launchedBy` is the sender of the token's launch transaction, when we could find it. */
export function findings(token: string, pools: Map<string, Pool>, launchedBy: string | null): Findings {
  const t = token.toLowerCase(), side = (x: string) => ({ token: x, pool: pools.get(x) ?? null });
  const known = KNOWN_TOKENS.find((k) => k.token === t) ?? null;
  const loop = findLoop(t, TXS, pools.get(t) ?? null);
  const others = KNOWN_TOKENS.filter((k) => k.token !== t);

  const links = others.flatMap((other) => {
    const link = findLink(side(t), side(other.token), TXS);
    if (!link.linked) return [];
    const text = link.how === "same-main-wallet"
      ? "One main wallet paid both creators before launch, and both sent BNB back to it."
      : `The wallet that created one sent ${formatBnb(link.wei)} to the wallet that created the other.`;
    return [{ ...link, other, text }];
  });

  const behind = new Set([loop.creator, loop.mainWallet, launchedBy?.toLowerCase()].filter((w): w is string => !!w && !KNOWN_WALLETS.has(w)));
  const repeats = others.filter((k) => {
    const l = findLoop(k.token, TXS, pools.get(k.token) ?? null);
    return l.state === "drained-loop" && (behind.has(l.mainWallet!) || behind.has(l.creator!));
  });

  const headline =
    loop.state !== "none" || loop.drained ? describeLoop(loop)
    : repeats.length ? `The wallet behind this token was behind ${plural(repeats.length)}.`
    : links.length ? `Linked to ${links.length === 1 ? "another token" : `${links.length} other tokens`}.`
    : "No proven links yet. That is not the same as safe.";
  return { known, loop, steps: stepsOf(loop), links, repeats, headline };
}

/** Links published before Dead Threads, so there's no reward for them. The TAKE link is open for tips. */
export const PUBLISHED_PAIRS: ReadonlySet<string> = new Set([pairKey(hero.token, doge.token)]);
