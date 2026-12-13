# Long Loom — ship checklist (Consumer apps track · web app)

Deadline: **15 Dec 2026, 23:59 UTC** (00:59 Lagos time on 16 Dec). Target: submit by **midday 15 Dec**.
**Dec 9–11 belong to the other deadline.** Only the ⏱ setup items before then, if you have a spare moment.

Judged on: usefulness · CoinGecko data at work · execution (runs from the README) · Solana integration.

## Done

- [x] CoinGecko probe (7 Dec): holder endpoints work on fresh pump.fun tokens; AI insights unreliable (dropped)
- [x] Backend: cloth engine, on-chain recipe (Metaplex Core, Attributes authority None), re-weave from chain, seal claim/reconcile, provenance, fonts, preview fallback
- [x] Renamed to Long Loom; **Consumer apps track, web app** (Seeker/Android dropped 9 Dec)
- [x] Design: Mobile web (13 screens + app map) and Desktop web (8 pages) on the canvas
- [x] First UI pass (9 Dec, old plan): home with examples, `/oracle/[token]` with card, legend, verdict line, seal button (3 states) and OG image, `/cloth/[asset]` with recipe table + explorer link, footer. **Restyle these to the new design; don't start over.**
- [x] Decisions: one seal per token per day + witnesses; caller handle + post link; devnet; user signs a message; RPC next to CoinGecko; scan mobile-only

## Setup (⏱ = small, can be done before Dec 12)

- [x] ⏱ Supabase project; run `001_mints.sql`
- [x] ⏱ Dedicated devnet sponsor wallet, funded; `.env.local` from `env.example` (**never paste keys in chat or commit them**)
- [ ] ⏱ Free Solana mainnet RPC key (e.g. Helius) → `SOLANA_MAINNET_RPC_URL`
- [ ] ⏱ Telegram bot from BotFather → `TELEGRAM_BOT_TOKEN`; pick a `TELEGRAM_WEBHOOK_SECRET`
- [ ] ⏱ `npx web-push generate-vapid-keys` → `VAPID_PRIVATE_KEY` (server) + `NEXT_PUBLIC_VAPID_PUBLIC_KEY`
- [x] `npm run test:mint` passes on devnet; ~0.0036 SOL per seal with provenance
- [ ] Deployed on Vercel with env vars; `/api/preview/<token>` shows proverb text
- [x] **Probe** (13 Dec: all work — authorities are in CoinGecko `/info`, top holders carry address + USD value, trades give kind/USD/wallet/time, `/search/pools` finds copycats): top pool + creation time (`?include=top_pools`); recent trades (buy/sell, USD size, wallet); on-chain search by name for copycats

## Dec 12 — the reading (biggest impact)

- [x] `src/lib/rpc.ts`: authorities + Token-2022 extensions (mainnet; public RPC until `SOLANA_MAINNET_RPC_URL` is set)
- [x] `src/lib/risk.ts` + test with AVA numbers (`npm run test:risk`); `GET /api/reading/[token]`
- [x] Layout (wallet button comes with the wallet adapter): desktop top bar (Check · Watch · Receipts · Account, ⌘K, wallet) and phone bottom tabs; "Data by Coingecko API" footer; tokens + fonts
- [x] `/oracle/[token]` (copycats line + track record strip done 13 Dec) desktop bento + phone verdict (3, 3b): verdict, cloth, if they sell, red flags (authorities, concentration, sells, pool age, turnover), safe size, still alive?, who's trading? ("coming soon" until wired), legend; OG image
- [x] Ways in (name search → copycats done 13 Dec; DexScreener pool links resolve to the token): paste/search (addresses, `solana:` URIs, pump.fun/DexScreener/Solscan links), paste-from-clipboard button, ⌘K palette (desktop)
- [x] Home `/` (desktop + phone welcome); example tokens show today's live verdict (bot section once the bot exists)
- [x] Motion + vibration, all off under reduced motion
- [ ] Twi speaker has checked every name/meaning in `reading.ts`

## Dec 13 — seal, receipts, watch

- [x] `002_web.sql`
- [x] Wallet adapter (Phantom, Solflare, Backpack; MWA on Android browsers — still to try on a phone)
- [x] `POST /api/seal/prepare` + `/submit` (`npm run test:seal`: bad sig 401, replay 409, verified from chain; `npm run verify:seal <asset>`) (message signing, sponsor mints on devnet, provenance incl. `sealerSig`, `caller`, `callerLink`)
- [x] Seal sheet/card (try once with a real wallet in the browser): caller + post link (validated), **Sign with your wallet**, weaving loader, stamp; already sealed → receipt
- [x] `/cloth/[asset]` receipt: then vs now, signature verified, source, **Sign as witness** (`/api/witness`)
- [x] `/caller/[handle]` (done 13 Dec) + ~~`/account`~~ + ~~`/receipts`~~ (done 13 Dec: Sealed by me, Witnessed by me, Callers, wallet; Seeker badge still to do)
- [x] `/watch`: rules + switches, watcher cookie; **browser alerts** (service worker + Web Push) and **Telegram connect** (`/start <linkToken>`)
- [ ] `/api/cron/watch` (built + run once 13 Dec) + external scheduler every 15 min (needs the deploy); one real browser alert and one Telegram alert arrive
- [ ] (built, needs token + webhook) Telegram bot also replies in groups to addresses + `/check` (card image, verdict, link)
- [ ] Send the link to 20–50 people (Superteam Nigeria, classmates); fix the top 2 confusions

## Dec 14 — mobile extras, polish, demo

- [x] PWA: manifest, icons, install prompt on mobile, **share target `/share`** (built 13 Dec; Android share-sheet test still to do on a phone) (test on Android: Telegram → Share → Long Loom)
- [x] `/scan` (mobile only): BarcodeDetector / `@zxing/browser`; hidden on desktop (built 13 Dec; test on a phone)
- [x] If the probe passed: ~~who's trading + sell pressure~~ (done 13 Dec); copycats page + banner
- [ ] Seeker Genesis Token badge (SIWS + `/api/sgt/verify`) — bonus
- [ ] Abuse guards (AGENTS.md → Abuse cases): "we can't see linked wallets" line + timestamps on cards, receipts lead with now, "not an endorsement", signing explainer, per-wallet + per-chat limits
- [ ] Bad input handled kindly: no address in shared text, unknown token, USDC/SOL, wallet declined, offline
- [ ] Every page checked at 390 px and 1440 px; keyboard and screen reader basics
- [ ] Seal 5–10 real calls (with callers + links) and add a few witnesses so receipts have content
- [x] **"How did past verdicts age?"** strip on the Reading page + `/api/track-record` (from sealed receipts: then vs now per verdict level; small sample shown honestly)
- [x] README (rewritten + clean-clone tested 13 Dec): what it is, live URL, bot link, setup, **How Coingecko API is used**, **How Solana is used** (wallet-signed seals, Metaplex Core, on-chain recipe, devnet, SGT), tested wallets, built from 7 Dec; test from a clean clone
- [ ] **Demo video under 3 minutes**, public link:
  1. Group chat: an address is dropped → the bot replies "High risk" / or share it to Long Loom on a phone (25s)
  2. Verdict: top 10 hold 70.6%, 6× the pool, authorities, sells, safe size; the cloth explained (40s)
  3. Seal: caller + link → sign with wallet → weaving → stamp → receipt; a friend signs as witness (40s)
  4. Watch: switch on alerts → a browser/Telegram alert arrives → back to the verdict (20s)
  5. Copycats + caller record; scan a QR on the phone (20s)
  6. One slide each: CoinGecko data and Solana (15s)

## Dec 15 — submit (buffer day, no new features)

- [x] Fresh clone → README → works (13 Dec: install, tests, build, every page + API, verify:seal)
- [ ] `git log -p | grep -iE "CG-|secret|PRIVATE|bot[0-9]+:"` finds nothing; view-source of the live site shows no keys (if one leaked: rotate it)
- [ ] Every data screen, card, alert and bot reply shows "Data by Coingecko API"
- [ ] Post on X tagging **@coingecko_api** and **@superteam** with the video + link
- [ ] Submit on **Superteam Earn → Consumer apps**: repo, live URL, video, X post, bot link
- [ ] Submitted before 12:00 UTC ✅

## Stretch (only if everything above is ticked)

- [ ] Blink/Action: "Seal this reading" from a post on X
- [ ] Screenshot reading in Scan (OCR)
