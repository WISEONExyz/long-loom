<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->


# Long Loom — agent guide (Consumer apps track, web app)

You are helping a solo developer ship **Long Loom** as a **responsive web app** (desktop + mobile web, installable as a PWA) for the Long Tail hackathon (CoinGecko API × Superteam, Solana), **Consumer apps** track. Hard deadline **15 Dec 2026, 23:59 UTC**; aim to submit by midday. The owner is busy until 11 Dec — prefer small, finished steps; never leave the build broken.

Read `CHECKLIST.md` for what's left; tick items as you finish them. (The Seeker/Android plan was dropped on 9 Dec: no Expo, no APK.)

## The product

**"Check before you ape — and keep receipts."** Someone drops a Solana contract address in a group chat. On any device they open Long Loom (paste it, share it to the installed app, scan its QR on a phone, or follow a shared link) and get a plain verdict plus a Kente cloth: who holds it, what happens if they sell, whether the creator can still print or freeze, whether people are selling now. They can **watch** it (alerts in the browser or on Telegram) and **seal** today's reading on Solana by signing with their wallet, so a shill becomes a permanent receipt.

Copy says **check / verdict / watch / seal / receipt / witness**, never "mint / collect / NFT".

### Judging (design every feature against it)

1. **Usefulness** — would someone use it next week? → the group-chat moment, alerts, receipts.
2. **CoinGecko data at work** — every verdict line is a CoinGecko number (RPC only fills gaps).
3. **Execution** — works end to end; a judge can run it from the README.
4. **Solana integration** — on-chain data, wallets, programs, Actions/Blinks → wallet-signed seals, Metaplex Core receipts with on-chain recipes, Genesis Token badge.

Track brief: "a clear answer without jargon or ten-tab dashboards". Their suggested idea #1 is a pre-swap token check (liquidity, pool age, mint/freeze authority, holder concentration, recent sell pressure, in plain language) — we cover all of it; our differences are the receipts/witnesses, the cloth, and "if they sell".

### Rules

- Working product that uses Solana. Not a reskinned starter recipe.
- **No leaked keys** (disqualification). Secrets stay server-side.
- **"Data by Coingecko API"** on every screen, card image, alert and bot reply that shows data.
- Submit on Superteam Earn (Consumer apps track) before the deadline; README must let a judge run it.

## Design (source of truth)

Canvas: https://claude.ai/artifact/55Dcj3BSSpeDn6YJUFGsxo — page **Screens · desktop + phone**: one row per route, the desktop page (1440) next to the **same responsive page** at phone width (390). Each pair is one design with one breakpoint at **768 px**: build it once with responsive CSS, not two apps. Rows: Home · Reading (`Main`) · Seal (dialog on desktop, bottom sheet on phone) · Receipt · Watch · Receipts · Account · Copycats · Caller record, then phone-only Scan, Shared from a chat, and the bot reply. Page **App map** shows how they connect.

The grey browser address bar on the phone frames is mockup framing — don't build it. Hidden below 768 px: the top bar and ⌘K hint (`.desk`). Shown only below 768 px: bottom tabs, the compact header, Scan, "Add to home screen", the share-in hint (`.phone`).

Bracketed values (`[SELL]`, `[NOW]`, `[WALLET]`…) are live data.

### Navigation (decided — no side menu)

- **Phone:** bottom tabs **Check · Watch · Receipts · Me**, fixed, frosted.
- **Desktop:** the same four in a sticky top bar (**Check · Watch · Receipts · Account**) + "Paste anywhere ⌘K" + wallet button.
- Every way in lands on the **Reading/Verdict** page `/oracle/[token]`. From there: more detail, copycats, Watch, Seal, Share.
- **Scan is mobile-only**: render the Scan tile/route only when `matchMedia('(pointer: coarse)')` matches **and** `navigator.mediaDevices?.getUserMedia` exists. Never on desktop.

### Tokens

| Token | Value |
|---|---|
| Ground | `#FFF5E1` + halftone dots `radial-gradient(rgba(94,48,35,.10) 1px, transparent 1.3px)` at `7px 7px` |
| Card | `#FFFBF2`, border `1px solid rgba(94,48,35,.14)`, radius 20–28 |
| Ink / dark card | `#2B1A12`; secondary text `#5E3023`; labels `#B5674D` (≥ 13px) |
| Accent (fills only, never text on cream) | `#FFE46D → #FFB924 → #F27F01` |
| Risk | High `#B3261E`, Lower `#1D7A3E`, Caution `#FFB924`, unknown `#D9C7A8`, links/focus `#1E4A93` |
| Fonts | Bricolage Grotesque 800 (display), Inter (body), JetBrains Mono (addresses) via `next/font/google` |

Touch targets ≥ 44 px; real `<button>`/`<a>`/`<label>`; focus-visible 3px `#1E4A93`; contrast ≥ 4.5:1; risk never colour-only (✕ ! ✓ ? + words).

### Motion and feel

Staggered card rise; count-up on the headline % and $; bars grow; cursor spotlight on the verdict card and 3D tilt on the cloth (desktop only); weaving loader while sealing (7 Kente strips, 90 ms apart, shown instantly); SEALED stamp with overshoot; Home: drifting colour blobs + proverb marquee. On Android, `navigator.vibrate` by risk level when the verdict appears (High `[60,40,60]`, Caution `[40]`, Lower `[15]`) and on the stamp. **All motion off under `prefers-reduced-motion`.**

## Routes

| Route | Page |
|---|---|
| `/` | Home: hero, search, example tokens, three steps, "add the bot" |
| `/oracle/[token]` | Reading/Verdict (+ OG image `/api/preview/[token]`) |
| `/copycats?name=` | Is this the real one? |
| `/cloth/[asset]` | Receipt (then vs now, signature, source, witnesses) |
| `/caller/[handle]` | Caller record |
| `/watch` | Watched tokens, rules, alert channels |
| `/receipts` | Sealed by me, Witnessed by me, Callers you've sealed |
| `/account` | Wallet, Seeker badge, alerts, app settings |
| `/scan` | Mobile only: camera QR scanner |
| `/share?text=&url=` | PWA share target: extract the first Solana address → redirect to `/oracle/<addr>`, else `/` with text prefilled |

## Ways in (web versions)

1. **Paste / search** (all): input accepts an address, a `solana:` URI, a pump.fun/DexScreener/Solscan link (extract the mint), or a name → Copycats.
2. **Paste from clipboard** (all): a button that calls `navigator.clipboard.readText()` on tap (browsers block silent reads). Desktop: ⌘K / Ctrl+K opens a paste palette.
3. **Share to Long Loom** (Android, installed PWA): `manifest.webmanifest` with `share_target: { action: '/share', method: 'GET', params: { text: 'text', url: 'url' } }`. Show an "Add Long Loom to your home screen" prompt (`beforeinstallprompt`) on mobile.
4. **Scan** (mobile only): `BarcodeDetector` when available, else `@zxing/browser`; accept raw addresses and `solana:` URIs.
5. **Alerts**: a browser notification or Telegram message links to `/oracle/<addr>`.
6. **Shared links**: card and receipt URLs with Open Graph images.

## Backend API (Next.js route handlers; JSON unless noted)

| Route | Purpose |
|---|---|
| `GET /api/reading/[token]` | `{ token, symbol, verdict: { level, headline }, reading: { twi, english, why }, metrics, flags: [{ id, status: 'fail'\|'warn'\|'pass'\|'unknown', text, source }], dumpRisk: { top5Usd, poolUsd, ratio }, safeSizeUsd, pulse: { holders, volume24hUsd, holderTrend7dPct, poolAgeHours }, trading: { trades, uniqueWallets, top4SharePct, sellSharePct } \| null, copycats: { others, realIsListed }, images: { card, cloth }, attribution }`; cache 60 s |
| `GET /api/preview/[token]` | (exists) card PNG |
| `GET /api/copycats?name=` | `{ real?, others: [{ address, ageHours, holders, poolUsd, listed }] }`; ≤ 15 lookups, cache 10 min |
| `POST /api/seal/prepare` | `{ token, sealer, caller?, callerLink? }` → `{ claimId, message }` or `{ alreadySealed: { asset, receiptUrl } }` |
| `POST /api/seal/submit` | `{ claimId, signature }` → `{ state, asset, explorer, receiptUrl }` |
| `GET /api/mint?token=` | (exists) today's seal state |
| `POST /api/witness`, `GET /api/witness?asset=` | sign as witness / count + recent |
| `GET /api/caller/[handle]` | calls + stats |
| `POST /api/sgt/verify` | SIWS output → `{ verified, sgtMint? }` |
| `POST/GET/DELETE /api/watch` | watched tokens + rules for a **watcher id** (random id in a cookie; linked to the wallet if connected) |
| `POST /api/push/subscribe` | save a Web Push subscription for the watcher |
| `GET /api/cron/watch` | `Authorization: Bearer $CRON_SECRET`; every 15 min from an external scheduler (cron-job.org or Supabase `pg_cron` + `pg_net`; Vercel Hobby crons are daily only) |
| `POST /api/telegram` | bot webhook (verify `X-Telegram-Bot-Api-Secret-Token`): group replies to addresses + `/check`, and `/start <linkToken>` to link a private chat for alerts |
| `GET /api/meta/[asset]`, `GET /api/cloth/[asset]` | (exist) NFT metadata/image from the on-chain recipe |
| `GET /api/track-record` | "How did past verdicts age?": for minted seals ≥ 24 h old, group by sealed verdict level → `{ level, count, medianPriceChangePct, poolGonePct, holdersFallingPct }`; current numbers from CoinGecko, cache 1 h |

### Track record (Dec 14)

A strip on the Reading page under the verdict: "Past High-risk verdicts: [N] sealed · median price since [−X%] · [Y%] lost their pool" (same for Caution and Lower risk). Built only from sealed receipts (the sealed recipe is the "then", CoinGecko now is the "now"). Show the sample size, write "not enough sealed readings yet" under 5 per level, and never fill gaps or invent figures — fabricated results disqualify an entry. Link each row to the receipts it counts.

## Verdict and checks (`src/lib/risk.ts`, pure, unit-tested)

All numbers come from data we fetch. Missing → `unknown` ("not enough data"), never ✓.

- **Authorities** (Solana RPC `getAccountInfo(mint, jsonParsed)` on mainnet): freeze authority set → fail "the creator can freeze your tokens"; mint authority active → fail "the creator can print more"; both revoked → pass. Token-2022: permanent delegate → fail "someone can move your tokens"; transfer fee → warn with the %.
- **Concentration**: top-10 excluding LP-labelled wallets ≥ 60% → fail; biggest non-LP wallet's USD value > pool liquidity → fail; developer > 5% → fail.
- **Sell pressure** (top pool's recent trades — CoinGecko, RPC fallback): sells ≥ 80% of USD volume in the last hour fail, ≥ 65% warn.
- **Pool age** (top pool creation time): < 1 h fail, < 24 h warn.
- **Turnover** (24h volume ÷ liquidity) ≥ 10 warn; **holders falling** over 7 days warn.
- **Verdict**: `High risk` if any authority fails, top-10 ≥ 60%, biggest wallet > pool, dev > 5%, or sell pressure fails. `Caution` if any other fail, ≥ 2 warns, or the top-10 share is unknown. Else `Lower risk`. Never "safe".
- **Dump-risk**: top-5 non-LP holders' USD value vs `total_reserve_in_usd`, with the ratio.
- **Safe size**: R = liquidity ÷ 2; `0.02 × R ÷ 0.98`, 2 significant figures, labelled an estimate; advise 1–2% slippage.
- Test with AVA (7 Dec): top-10 ex-LP 70.6%, top-5 value $4.72M, pool $742,029 → High risk, ratio ≈ 6.4×, safe size ≈ $7,600.

## Solana RPC next to CoinGecko

CoinGecko is the core; a mainnet RPC (`SOLANA_MAINNET_RPC_URL`, e.g. free Helius, server only) fills gaps: authorities + Token-2022 extensions (always), trades fallback (≤ 100 tx, cache 2 min), SGT check. Copycats stay CoinGecko-only. Each flag carries `source: 'coingecko' | 'rpc'`.

## Sealing (decided 9 Dec)

One seal per token per UTC day for everyone; caller = handle **and** post link; **devnet**; the user signs a **message**, the sponsor pays.

1. **Seal today's reading** → `POST /api/seal/prepare { token, sealer, caller?, callerLink? }` → `{ claimId, message }`:
   ```
   Long Loom seal
   token: <mint>
   date: <YYYY-MM-DD UTC>
   recipe: <sha256 of the recipe attributes>
   caller: <handle or ->
   source: <link or ->
   nonce: <claimId>
   ```
2. Browser: `@solana/wallet-adapter-react` `signMessage(utf8(message))` (Phantom, Solflare, Backpack…; on Android browsers the adapter also offers Mobile Wallet Adapter) → `POST /api/seal/submit { claimId, signature }`.
3. Backend: verify ed25519 against `sealer` + the exact message → mint with the **sponsor only** (fee payer + update authority), owner = sealer, recipe in Attributes (authority None) + provenance `sealer`, `sealerSig`, `caller`, `callerLink`, `seeker` → claim → send → confirm → reconcile.
4. Receipts show "✓ Signed by 7xKX…" with a "How to verify" explainer (rebuild the message from the attributes, check the signature).

A signed message is the same on every network and wallet, so devnet never confuses a wallet. Label "Solana devnet" in the seal sheet and on receipts. The SGT check reads mainnet.

**Already sealed today → witnesses:** the receipt shows **Sign as witness** → `signMessage("Long Loom witness\nasset: <asset>\nnonce: <n>")` → `POST /api/witness` → stored off-chain (free), one per wallet per asset; shown as "[W] witnesses also signed".

**Caller and source:** handle `^[A-Za-z0-9_]{1,15}$` (strip `@`); link only `https://x.com|twitter.com/<user>/status/<digits>` or `https://t.me/<channel>/<digits>`, ≤ 200 chars, never fetched server-side. Both optional, stored on-chain and in `mints`. Every surface: "Caller and source added by the person who sealed this". Numbers only — never "scammer", "rug" or similar about a person.

**Seeker Genesis Token badge (bonus):** Sign-In With Solana via the wallet adapter's `signIn` → `/api/sgt/verify` checks the wallet holds a Token-2022 mint matching the SGT's mint authority, metadata pointer and group (see Solana Mobile docs, "seeker-genesis-token"); record the SGT mint so one SGT badges one wallet. No SGT → no badge.

## Alerts

- **Watch** needs no wallet: a random watcher id (httpOnly cookie) owns the watch list; connecting a wallet links it.
- **Browser**: Web Push with VAPID (`web-push` on the server, a service worker `sw.js`), permission asked only when the user first taps Watch. Android Chrome works in the browser; iOS needs the installed PWA (iOS 16.4+) — say so in the UI.
- **Telegram**: "Connect" opens `https://t.me/<bot>?start=<linkToken>`; the bot's `/start` links that chat to the watcher; alerts arrive as bot messages with a link to the verdict.
- Cron re-reads watched tokens, compares with `last_state`, sends one alert per rule per token per 6 h max; 10 tokens per watcher; every alert ends "Data by Coingecko API".

## Supabase (`002_web.sql`)

- `mints`: + `sealer`, `sealer_sig`, `caller`, `caller_link`, `seeker boolean`; unique `(token, date, cluster)`; index `caller`, `sealer`.
- `witnesses(asset, wallet, signature, created_at)`, unique `(asset, wallet)`.
- `watchers(id, wallet, telegram_chat_id, link_token, created_at)`.
- `watches(id, watcher_id, token, rules jsonb, last_state jsonb, last_notified jsonb, created_at)`, unique `(watcher_id, token)`.
- `push_subscriptions(id, watcher_id, endpoint unique, keys jsonb)`.
- `sgt_claims(sgt_mint unique, wallet, verified_at)`; `bot_replies` for bot rate limits.
- RLS on, service role only; public read of `mints` where `status = 'minted'`.

## Architecture

```
src/lib/cloth/      deterministic engine (types, metrics, spec, render, reading, recipe, index)
src/lib/risk.ts     verdict, flags, dump-risk, safe size (new, pure)
src/lib/coingecko.ts, src/lib/rpc.ts (new), src/lib/solana.ts, src/lib/seal.ts, src/lib/supabase.ts, src/lib/png.ts
src/lib/alerts.ts   rule evaluation + web push + telegram send (new)
src/app/            pages (routes above) + api/
public/manifest.webmanifest, public/sw.js
supabase/migrations/001_mints.sql, 002_web.sql
```

## Abuse cases (design against these)

| Abuse | Guard |
|---|---|
| Bundled wallets pass the concentration checks; "Lower risk" screenshot used as marketing | Never "safe"; every card says "we can't see wallets controlled by the same person"; show "[N] of top 50 holders are under 7 days old" when the data allows; timestamp on every shared card |
| Sealing your own token on a good day to fake credibility | Receipts lead with **now**, banner when the verdict got worse; "A seal records what the data said, not an endorsement" |
| Sybil witnesses | Show a plain count, never a trust score; optional: count only wallets older than 7 days or holding SOL |
| Fake or smear caller tags | "Added by the person who sealed this" everywhere; "verified caller" only if the caller linked the sealing wallet; report link; numbers only |
| Look-alike site / bot used for wallet drainers | Long Loom only asks for plain-text message signatures starting "Long Loom seal" / "Long Loom witness" — say so in the seal sheet and README; never request transactions or token approvals; publish the official domain and bot handle |
| Draining the sponsor wallet / CoinGecko quota / bot spam | Existing IP limits + daily cap + one seal per token per day, plus a per-wallet limit and per-chat bot limit |
| Fake volume | Keep "Who's trading?" (few wallets + big volume) — wire it, it's the honest counter |

## Invariants — never break these

- **Secrets server-side only**: `CG_API_KEY`, `SPONSOR_SECRET_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SOLANA_MAINNET_RPC_URL` (if it holds a key), `CRON_SECRET`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `VAPID_PRIVATE_KEY`. Only `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `NEXT_PUBLIC_SUPABASE_URL/ANON_KEY` and `NEXT_PUBLIC_SOLANA_CLUSTER` may be public. Server modules import `server-only`. Never commit `.env.local`.
- **Determinism** of `weave()`; **ENGINE_VERSION** bump + old path kept for any cloth-output change after real seals (provenance and verdict text don't count); **previews equal seals** (`freeze()`); **UTC day** (`utcDay()`); **never delete a `sent` row blindly**; **a seal must fit one Solana transaction (1232 bytes)**: recipe + seal attributes are checked by `sealTxSize()` in prepare, before anyone signs (worst case today: 1226); **recipe immutable**; **proverbs hand-written** (no AI Twi); **rate limits on** (seal, witness, watch, push, bot); **no financial-advice wording** ("risk", "estimate", "not enough data"; never "safe to buy").

## Commands

```bash
npm run dev; npm run build; npx tsc --noEmit; npm run check:recipe; npm run samples; npm run test:mint
npx web-push generate-vapid-keys   # once, for browser alerts
```

After every change: `npx tsc --noEmit && npm run check:recipe && npm run build`. Touching sealing → `npm run test:mint` + one real wallet in the browser. Check every page at 390 px and 1440 px wide.

## Do not build

Native/Expo apps, prediction games, leaderboards, auto-sealing crons, Kente Seal encryption, AI-generated text or proverbs, wallet-scan, Scan on desktop. **Blinks/Actions** only if every Dec 12–14 item is done (the track mentions them — a "Seal this reading" Blink is the stretch).
