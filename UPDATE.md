# UPDATE — Long Loom goes multi-chain (Solana + Base)

> For the coding agent. Read the whole file first. AGENTS.md still applies everywhere: secrets server-side only, "Data by Coingecko API" on every data screen, never "safe", proverbs hand-written, risk wording only ("risk", "estimate", "not enough data").
>
> **This replaces any earlier UPDATE.md (the MagicBlock "Kente Packs on Solana" plan is cancelled).**

## Goal

One Long Loom, two chains. **No fork.** Every feature works on Solana and Base, chosen by a switch or detected from the address. Then two Base-first additions:

1. **Long Loom as a Base mini app**: it opens inside Base App / Farcaster straight from a post, with the cloth as the post preview.
2. **Kente Packs on Base**: rip 3 new Base tokens (Pyth Entropy randomness), call the one that survives 24 hours, settle with CoinGecko data. Points only.

## Golden rules

1. **Don't break the live Long Tail entry.** Judging results are due 22 Dec. Until they're out, work on branch `multichain` and ship to a **Vercel preview**. Merge to `main` only after results, and only when every Solana flow still passes.
2. **Solana behaviour must not change.** Old URLs (`/oracle/<solana mint>`, `/cloth/<asset>`, `/caller/...`) keep working. Run the existing checks (`npx tsc --noEmit && npm run check:recipe && npm run build && npm run test:mint`) after every phase.
3. **Copy official docs/examples for anything Base-specific** (MiniKit / mini app SDK, OnchainKit, Pyth Entropy, paymaster). Don't invent APIs or contract addresses. Sources:
   - Mini apps: https://docs.base.org/mini-apps (use their `llms.txt` and the "Existing apps" quickstart)
   - Pyth Entropy (EVM): https://docs.pyth.network/entropy (contract addresses and fees: their chainlist page)
   - CoinGecko onchain API docs / MCP for exact endpoint paths and fields
   If this file disagrees with those docs, **the docs win**.
4. **Testnet for anything that writes:** seals and packs on **Base Sepolia**, reads from **Base mainnet** data (CoinGecko + mainnet RPC). Same split as Solana (devnet writes, mainnet reads).
5. **Points only** in Kente Packs. No wagering, no token buys, no prizes in money.

## Phase 0 — check before building (≤ 1 hour)

- [x] **Holder data on Base:** CoinGecko posted a notice about removing holder data from more networks. Call `/onchain/networks/base/tokens/{address}/info` and `/top_holders` and `/holders_chart?days=7` on 3–5 live Base tokens (one trending, one brand-new, one established). Record which fields come back (holders count, top-10 %, developer %, LP label on holders, any security fields). **If top holders don't work on Base, stop and tell the owner** — the verdict depends on it.
- [x] `new_pools` and `trending_pools` for `network=base` return base tokens with liquidity and pool creation time.
- [x] Base token info: note any security / honeypot / tax fields CoinGecko returns (use them if present).
- [x] Write findings into `docs/base-probe.md`.

## Phase 1 — chain as a first-class idea (shared core)

- `src/lib/chains.ts`: `type Chain = 'solana' | 'base'`; per chain: CoinGecko network id (`solana`, `base`), address regex (`SOLANA_ADDRESS`, EVM `^0x[a-fA-F0-9]{40}$`), explorer URLs (token, tx, NFT), seal network label (`Solana devnet` / `Base Sepolia`), mainnet RPC env name.
- `detectChain(input)`: `0x…` → base, base58 32–44 → solana; links: basescan / dexscreener `/base/` / geckoterminal `/base/` → base. Ambiguous → ask with a chain switch.
- `src/lib/coingecko.ts`: every function takes `chain`. Default `solana` so old callers don't change.
- **Routes:** add `/oracle/[chain]/[token]` as the canonical page. Keep `/oracle/[token]` (redirect to `/oracle/solana/<token>` when it's a Solana address, `/oracle/base/<token>` for `0x`). Same pattern for `/api/reading/[chain]/[token]` (keep the old route as an alias).
- **Cloth engine:** chain goes into the recipe (`chain` attribute) and into the seed (`chain:address:date`). **Bump `ENGINE_VERSION` only for Base recipes**: Solana recipes and their seed must produce exactly the same cloth as today (`npm run check:recipe` must still pass on old fixtures). Easiest: if `chain === 'solana'`, keep the old seed format.
- **UI:** a small chain switch (Solana / Base) next to the search box and in the ⌘K palette; chain badge on every card, receipt and alert. Examples on Home: two Solana, two Base.
- **Supabase `003_multichain.sql`:** add `chain text not null default 'solana'` to `mints`, `watches`, `witnesses` (via asset), `snapshots`, `bot_replies`; update unique keys to include `chain` (e.g. `mints (chain, token, date, cluster)`).

## Phase 2 — Base verdict checks

Same verdict levels and thresholds as Solana (top-10 ex-LP ≥ 60% → fail; biggest wallet > pool → fail; developer > 5% → fail; sells ≥ 80%/≥ 65%; pool age < 1h/< 24h; turnover ≥ 10 warn). Replace the Solana "authority" checks with EVM ones, read from a **Base mainnet RPC** (`BASE_MAINNET_RPC_URL`, server only) with `viem`:

| Check | How | Flag text |
|---|---|---|
| Owner still in control | call `owner()`; zero address or reverts → renounced | fail "The creator still controls the contract" / pass "Ownership renounced" |
| Upgradeable | read the EIP-1967 implementation slot | warn "The contract can be swapped for new code" |
| Can print more | bytecode contains the `mint(address,uint256)` selector `0x40c10f19` (or CoinGecko security field says mintable) | warn "There may be a way to print more" (it's a heuristic: say so) |
| Tax / honeypot / blacklist | **only** if CoinGecko returns security fields for it | use their values; otherwise `unknown` |

Anything not checked → `unknown` ("not enough data"), never ✓. Each flag keeps `source: 'coingecko' | 'rpc'`.

## Phase 3 — seals on Base

Same product rules: one seal per token per UTC day **per chain**, caller handle + post link, the user signs a **message**, the sponsor pays, witnesses are free off-chain signatures.

- Wallets: keep the Solana wallet adapter; add **wagmi + viem** with **Coinbase Smart Wallet** (via OnchainKit) plus injected wallets (MetaMask, Rabby). Show the right wallet button for the chosen chain.
- Message: the same text as Solana (`Long Loom seal\ntoken: …\nchain: base\ndate: …\nrecipe: …\ncaller: …\nsource: …\nnonce: …`), signed with `personal_sign` (EIP-191). Verify with `viem` `verifyMessage` (this also supports smart-wallet signatures via ERC-1271/6492 — use the public client helper the viem docs recommend).
- **Contract `LongLoomReceipts` (Solidity, ERC-721, Base Sepolia):** OpenZeppelin ERC721. `mintSeal(address to, Recipe r, bytes sealerSig)` callable only by the sponsor (`MINTER` role). Store the `Recipe` struct on-chain **immutably** (token, date, verdict level, holders, top10ExLp bps, devPct bps, priceUsd e8, liquidityUsd, fetchedAt, sourceHash, caller, callerLink, engineVersion). Enforce one seal per `(token, date)` on-chain with a mapping. `tokenURI(id)` → `https://<site>/api/meta/base/<id>`, which re-weaves from the on-chain recipe (same as the Solana `/api/meta`).
  - Tooling: Foundry (or Remix to start). Tests for: only minter, one-per-day, recipe immutable, tokenURI.
  - Env (server only): `BASE_SPONSOR_PRIVATE_KEY` (dedicated, Base Sepolia only), `BASE_RECEIPTS_ADDRESS`, `BASE_SEPOLIA_RPC_URL`.
- Receipts page works for both: `/cloth/base/<tokenId>` and the old `/cloth/<asset>` for Solana.

## Phase 4 — Base mini app

Follow the "existing app" guide on docs.base.org (MiniKit / mini app SDK). Expected pieces (confirm names there):

- **Manifest** at `/.well-known/farcaster.json` with name "Long Loom", icon (`public/icon-512.png`), splash (cream `#FFF5E1` + mark), home URL, and the signed **account association** (the owner signs this once with their Farcaster/Base account; the agent prepares everything else). Set `noindex: true` while testing.
- **Provider** in the root layout; call the SDK's **ready** action when the page has painted, or the app hangs on the splash screen.
- **Embeds:** every `/oracle/[chain]/[token]` and `/cloth/...` page gets the mini-app embed meta tag with the cloth card image (3:2, use a new `/api/preview/[chain]/[token]?ratio=3x2`) and a button "Check it on Long Loom". This is what makes a pasted link show the cloth in the feed.
- **Inside the app:** no "Connect wallet" screen; use the host's wallet/context. Sessionless: everything works without login; signing appears only at seal/witness/packs.
- **Share:** "Share this reading" uses the SDK's compose-post action with the reading URL.
- **Notifications (optional):** if the SDK's notification support works in Base App, offer Watch alerts there too (third channel next to browser and Telegram).
- Test in the Base App preview/debug tool from the docs before posting.

## Phase 5 — Kente Packs on Base

**Game:** Rip a pack → Pyth Entropy draws 3 tokens from a snapshot of Base new/trending pools → Long Loom weaves a cloth + verdict for each → the player calls the one still alive in 24h → the server settles with CoinGecko data → right calls get +10 points and a "Called it" border. Leaderboard. Players can seal any of the 3 cloths with the normal seal flow.

**Alive rule (shown on the page):** after 24h, the top pool's liquidity is ≥ 50% of its value at rip time **and** price is ≥ 30% of rip-time price. No data → not alive ("no data").

**Candidates:** CoinGecko `new_pools` / `trending_pools` for `base`; base tokens only; drop WETH/USDC/USDT/cbBTC etc.; liquidity ≥ $5,000; 20–50 tokens; snapshot stored in Supabase (`pack_snapshots`, `pack_candidates`) with rip-time price + liquidity; `candidatesHash = keccak256(abi.encode(addresses))`; reuse a snapshot for 10 minutes.

**Contract `KentePacks` (Solidity, Base Sepolia), using Pyth Entropy V2:**
- Implements the Entropy consumer interface from `@pythnetwork/entropy-sdk-solidity` (callback + `getEntropy()`), exactly as their EVM guide shows.
- `openPack(bytes32 candidatesHash, uint16 count)` → stores a `Pack` (player = `msg.sender`, hash, count, openedAt), requests randomness. **The contract pays the Entropy fee from its own balance** (owner pre-funds it with Base Sepolia ETH) so players never send ETH. Revert clearly if the balance is too low.
- Callback → derive **3 distinct** indices `< count` from the 32-byte random number (`keccak256(rand, i)`, skip duplicates); set `drawn = true`; emit `PackDrawn(packId, picks)`.
- `makeCall(uint256 packId, uint8 choice)` → only the pack's player, `drawn`, not already called, `choice < 3`.
- `settle(uint256 packId, uint8 aliveMask)` → only `settler` (server key), `called`, `!settled`, `block.timestamp ≥ openedAt + ROUND_SECONDS`. `ROUND_SECONDS = 24 hours` (a separate **demo** deployment may use 120 s; never on the real one). Won → `points[player] += 10`.
- Events for everything; tests in Foundry with a mock Entropy, then a real run on Base Sepolia.

**Gas:** use the **Base paymaster** (via Coinbase Developer Platform / OnchainKit, per their docs) to sponsor `openPack` and `makeCall` for Coinbase Smart Wallet users, so playing costs nothing. Cap sponsorship to these two functions on this contract.

**Web:** `/packs` (both layouts, same design system): header with points and rank · "Rip a pack" (gold) · 3 cloths flip in after `PackDrawn` · "Call this one" · My packs (open / called / settled with countdown) · Leaderboard (top 20) · "How it's fair" note (Entropy draw + hash of the snapshot on-chain + the alive rule) · footer "Data by Coingecko API · Randomness by Pyth Entropy". Add **Packs** to the nav.

**API:** `POST /api/packs/open` (snapshot + hash), `GET /api/packs/[id]`, `GET /api/packs/leaderboard`, `GET /api/cron/settle` (Bearer `CRON_SECRET`; re-read CoinGecko, compute `aliveMask`, send `settle`, mirror to Supabase). Env (server only): `BASE_PACKS_ADDRESS`, `BASE_SETTLER_PRIVATE_KEY`, paymaster URL.

**Telegram + mini app hooks:** `/pack` in Telegram replies with a button to `/packs`; settled results post back to the chat the pack was shared from. In the mini app, "Share my pack" composes a post with the 3 cloths. The bot and server **never** sign `openPack`/`makeCall` for players.

## Order of work and checklist

- [x] Phase 0 probe → `docs/base-probe.md` (stop if Base holder data is missing)
- [x] Branch `multichain`, Vercel preview working (22 Dec: preview build green)
- [x] Phase 1: `chains.ts`, chain-aware CoinGecko helpers, new routes + redirects, chain switch, `003_multichain.sql`; **all Solana checks still pass** (22 Dec: tsc, check:recipe, test:chains, test:risk, test:watch, build pass; Solana cloths byte-identical to main. test:mint passes on devnet; 003 run in Supabase, chain column on all six tables)
- [x] Phase 2: Base RPC checks + verdict on a few real Base tokens (screenshot them for the README) (22 Dec: DEGEN, BRETT, AERO, QUADRA, USDC checked; screenshots in `docs/screens/`)
- [ ] Phase 3: `LongLoomReceipts` deployed on Base Sepolia; seal + receipt + witness work with Coinbase Smart Wallet and MetaMask
- [ ] Phase 4: mini app manifest + embeds + ready call; tested in the Base App preview tool; owner signs the account association
- [ ] Phase 5: `KentePacks` deployed on Base Sepolia (funded for Entropy fees); rip → draw → call → settle works end to end; paymaster sponsoring on
- [ ] Watch alerts and the Telegram bot accept Base addresses
- [ ] README: "Multi-chain: Solana + Base" section (what's new, contract addresses, how to run); keep the Long Tail section unchanged
- [ ] After Long Tail results: merge `multichain` → `main`
- [ ] Keys check: `git log -p | grep -iE "PRIVATE|secret|CG-"` finds nothing; no key in `NEXT_PUBLIC_*`

## Do not

- Fork the repo or duplicate pages per chain (one page, `chain` parameter).
- Change any Solana cloth for an existing recipe.
- Let the server sign player actions (opens, calls) — only seals (as sponsor, after the user's signed message) and settlements.
- Claim a Base check passed when it wasn't checked.
