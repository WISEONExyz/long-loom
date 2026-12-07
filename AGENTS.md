<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# Kente Oracle — agent guide

You are helping a solo developer ship **Kente Oracle** for the Long Tail hackathon (CoinGecko API × Superteam, Solana), **Consumer apps** track. Hard deadline: **15 Dec 2026, 23:59 UTC** (aim to submit by midday 15 Dec). The owner also has another deadline on 11 Dec, so prefer small, finished steps over big rewrites.

Read `README.md` for what the product is and `CHECKLIST.md` for what's left. Tick items in `CHECKLIST.md` when you finish them.

## The product in one sentence

Paste any Solana token → get a Kente cloth + Akan proverb that read its holders, price and mood → **"Seal today's reading"** mints it on Solana as a permanent record whose recipe lives on-chain.

The product is a **witness record**, not an NFT drop. Copy, buttons and pitch should say "seal / reading / record", not "mint / collect / NFT".

## Hackathon rules you must never break

1. **Never expose secrets.** `CG_API_KEY`, `SPONSOR_SECRET_KEY`, `SUPABASE_SERVICE_ROLE_KEY` are server-only. Never prefix them `NEXT_PUBLIC_`, never import `src/lib/coingecko.ts`, `solana.ts`, `supabase.ts`, `seal.ts` or `png.ts` from a client component (they import `server-only`, so the build will fail if you do). Never commit `.env.local`. A leaked key disqualifies the entry.
2. **"Data by Coingecko API" on every screen that shows data** — put it in a shared layout/footer component so no page can miss it. It is already on every card image.
3. **Must use Solana** (it does: Solana data + sealing).
4. **No reskinned starters.** Don't copy the hackathon's reference recipes.

## Architecture

```
src/lib/cloth/            pure TypeScript, no I/O — runs anywhere
  types.ts                TokenMetrics, ClothSpec, Reading
  metrics.ts              raw CoinGecko JSON → TokenMetrics (excludes LP wallets from concentration)
  spec.ts                 TokenMetrics → ClothSpec (strips, palette, density, symmetry, edge, dev thread)
  render.ts               ClothSpec → SVG cloth; renderCard() adds the caption + attribution
  reading.ts              TokenMetrics → proverb + plain-English "why" (hand-written rules)
  recipe.ts               on-chain recipe ⇄ Core attributes; ENGINE_VERSION; utcDay()
  index.ts                weave(metrics, date) → { spec, reading, cloth, card }
src/lib/coingecko.ts      server-only fetch of 5 endpoints + sha256 source hash
src/lib/solana.ts         Umi + Metaplex Core: mintCloth (send → onSent → confirm), readRecipe, assetExists
src/lib/seal.ts           sealing flow: rate limit → daily cap → claim → mint → reconcile
src/lib/supabase.ts       service-role client (server only)
src/lib/png.ts            SVG → PNG with bundled DejaVu fonts (fonts/)
src/app/api/              preview/[token], mint (GET state, POST seal), meta/[asset], cloth/[asset]
supabase/migrations/      mints, mint_attempts, snapshots (+ RLS)
scripts/                  render-samples, check-recipe (offline), test-mint (devnet round-trip)
```

## Invariants — do not break these

- **Determinism.** `weave(metrics, date)` must always produce byte-identical SVG for the same inputs. No `Math.random()`, no `Date.now()`, no locale-dependent formatting inside `src/lib/cloth` (use the seeded `seedrandom` RNG and `toLocaleString("en")` only).
- **ENGINE_VERSION.** Once anything is sealed on **mainnet**, any change to `spec.ts`, `render.ts`, `reading.ts` or `metrics.ts` that alters output for the same recipe must bump `ENGINE_VERSION` in `recipe.ts` **and keep the old code path** so old cloths still re-weave identically. Before mainnet (devnet only), changing output is fine.
- **Previews equal seals.** Always pass metrics through `freeze()` before weaving a preview, so the preview matches the sealed cloth exactly.
- **UTC day.** Every "today" uses `utcDay()`.
- **Never delete a `sent` mint row blindly.** A confirmation timeout often means the tx landed. Use `reconcile()` in `seal.ts` (checks the chain first).
- **The recipe is immutable** (Attributes plugin authority `None`). Don't add code that tries to update attributes.
- **Proverbs are hand-written.** Never generate Twi text with AI. Only use entries in `reading.ts`; new ones need the owner's approval and a Twi speaker's check.
- **Rate limits stay on.** Don't remove the IP limit, daily cap, or one-per-token-per-day rule; they protect the sponsor wallet.

## Commands

```bash
npm run dev            # local app
npm run build          # must pass before any commit
npx tsc --noEmit       # type-check
npm run check:recipe   # offline: recipe → attributes → recipe re-weaves identically
npm run samples        # renders samples/*.png from probe data
npm run test:mint      # devnet: mint → read back from chain → identical cloth (needs .env.local)
```

Run `npx tsc --noEmit`, `npm run check:recipe` and `npm run build` after every change. If you touched sealing, also run `npm run test:mint` on devnet.

## What to build next (in order)

Follow `CHECKLIST.md`. The UI spec, agreed with the owner:

1. **Shared layout**: header "Kente Oracle", footer with "Data by Coingecko API" (link to coingecko.com/api) + "Recipes live on Solana". Mobile-first; dark background (#151312) with cream text (#F2E9D6) to match the cards. Tailwind is installed.
2. **Home `/`**: one input "Paste a Solana token address" + **3–4 one-tap example tokens** (include one balanced token and one whale-heavy fresh pump.fun token so the contrast shows in 10 seconds). Use addresses the owner confirms are live; the 7 Dec probe found AVA `DKu9kykSfbN5LBfFXtNNDPaX35o4Fv6vJ9FKk7pZpump` (top 10 ≈ 71%) and Blip `2V1VcRwbu9qpdfApnZ8iMwX8dTjZJK8eRy55jR5Upump` (top 10 ≈ 24%).
3. **Reading page `/oracle/[token]`**:
   - the card image from `/api/preview/[token]`
   - a **legend** beside it mapping each visual feature to its number in plain words (strips ← holders, colour ← 24h change, busyness ← turnover, lopsided strip ← top-10 %, frayed edge ← holder trend, black thread ← dev holding). The legend is the product: judges must see that the art *is* the data.
   - a one-line **verdict** under the proverb (e.g. "Concentrated ownership. Be careful." / "Widely held and growing.") — derive it from the same metrics; add it to `reading.ts` as a new field, keep it plain English
   - the seal state from `GET /api/mint?token=`: `open` → button **"Seal today's reading — free"**; `in_progress` → "Sealing…" (poll every 3s); `sealed` → "Sealed today at HH:MM UTC" + the sealed cloth + "Verify on Solana" (explorer link). Never show an error for "already sealed".
   - optional "Send to my wallet" field (address) — wallet-adapter is not required.
   - Open Graph image = `/api/preview/[token]`, so shared links show the cloth.
4. **Sealed page `/cloth/[asset]`**: the sealed cloth from `/api/cloth/[asset]`, the on-chain recipe values as a small table ("Recorded on Solana"), explorer link, OG image = the cloth.
5. **Stretch, only if the checklist is otherwise done**: a history strip on `/oracle/[token]` showing this token's past sealed cloths side by side (query `mints` where token = X, status = minted, newest first).

Do **not** build: Blinks/Actions, prediction games, leaderboards, auto-minting crons, Kente Seal encryption, AI-generated text. These were considered and cut.

## Style

- Plain words in the UI. Explain, don't decorate. Every visual must be traceable to a number.
- Small components, server components by default, client components only for the input and the seal button.
- Errors shown to users are short and human; details go to `console.error` only.
