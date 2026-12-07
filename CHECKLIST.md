# Kente Oracle — ship checklist

Deadline: **15 Dec 2026, 23:59 UTC** (00:59 Lagos time on 16 Dec). Target: submit by **midday 15 Dec**.
Dec 9–11 belong to the other deadline. Don't touch this project then.

## Done (7 Dec)

- [x] CoinGecko probe: holder endpoints work on fresh pump.fun tokens; AI insights unreliable (dropped)
- [x] Cloth engine (strips, colour, density, symmetry, edges, dev thread) + proverb rules
- [x] On-chain recipe in Metaplex Core Attributes, authority None
- [x] Metadata + image re-woven from chain (`/api/meta`, `/api/cloth`)
- [x] Seal flow: per-IP limit, daily cap, one per token per UTC day, claim → send → confirm → reconcile
- [x] Provenance on-chain (`fetchedAt`, `sourceHash`) + private raw snapshots
- [x] Bundled fonts for PNG rendering on Vercel
- [x] Preview falls back to last snapshot if CoinGecko is down
- [x] README with "How Coingecko API is used" and "How Solana is used"; `env.example`

## Tonight / Dec 8: prove it on a real chain

- [x] Supabase project created; `supabase/migrations/001_mints.sql` run in SQL editor
- [x] New Phantom wallet **only for this app**, set to devnet, funded at faucet.solana.com
- [x] `.env.local` filled in (copy `env.example`). **Never paste keys into chat or commit them**
- [x] `npm install` → `npm run check:recipe` passes
- [x] `npm run test:mint` → prints Solscan link + "✓ Re-woven from chain: identical cloth"
- [x] `npm run test:mint <real token address>` with live CoinGecko data → passes, shows provenance
- [x] Note the **cost per seal** it prints → set sponsor budget (MINT_DAILY_CAP × cost)
- [x] `npm run dev`, open `/api/preview/<token>` → card shows, text visible
- [x] `curl -X POST localhost:3000/api/mint -H "content-type: application/json" -d "{\"token\":\"<address>\"}"` → `sealed`; repeat → returns the same seal (not an error)
- [x] Open `/api/meta/<asset>` and `/api/cloth/<asset>` → both work
- [ ] Push to GitHub (check `.env.local` is NOT in `git status`), deploy to Vercel, set env vars there, set `SITE_URL` to the Vercel URL
- [ ] On Vercel: `/api/preview/<token>` shows the proverb text (fonts deployed)

## Dec 12: UI (see AGENTS.md → "What to build next")

- [ ] Shared layout with "Data by Coingecko API" footer
- [ ] Home: address input + 3–4 example tokens (confirm they're still live)
- [ ] `/oracle/[token]`: card, **legend**, verdict line, seal button with all three states, OG image
- [ ] `/cloth/[asset]`: sealed cloth + "Recorded on Solana" recipe table + explorer link
- [ ] Mobile check on a real phone
- [ ] Twi speaker has checked every name and meaning in `src/lib/cloth/reading.ts` (ask Superteam Ghana / a friend); credit them in README

## Dec 13: harden + real users

- [ ] Send the link to 20–50 people (Superteam Nigeria, classmates); note what confuses them, fix the top 2
- [ ] Try bad input: invalid address, token with no CoinGecko data, very new token, USDC → friendly messages
- [ ] Rate limit works (6th seal in an hour from one IP → friendly 429)
- [ ] Stretch only if all above is done: history strip of past sealed cloths

## Dec 14: decide mainnet, demo, README

- [ ] **Mainnet or devnet?** Rules don't require mainnet. If going mainnet:
  - [ ] new dedicated sponsor wallet, small balance (cap × cost + margin)
  - [ ] `SOLANA_CLUSTER=mainnet-beta`, paid/private RPC URL (public mainnet RPC is rate-limited)
  - [ ] final domain set in `SITE_URL` **before** the first mainnet seal (the uri is baked into each asset)
  - [ ] freeze engine: after the first mainnet seal, any output change needs an `ENGINE_VERSION` bump (see AGENTS.md)
  - [ ] decide update authority: either keep it and say so in README (current wording), or revoke it after minting so name/uri can never change
- [ ] Seal 5–10 interesting tokens so the gallery/demo isn't empty
- [ ] README: screenshots of 2–3 real cards, live URL, judge can run it from README alone (test on a clean clone)
- [ ] Demo video **under 3 minutes**, public link. Show the cloth in the first 5 seconds. Script:
  1. Paste a whale-heavy token → lopsided cloth → *Obaakofo Mmu Man* → legend explains why (30s)
  2. Paste a healthy token → balanced cloth, contrast (20s)
  3. Seal today's reading → Solscan → recipe on-chain → re-woven image (40s)
  4. Second user pastes same token → "Sealed today at…" (10s)
  5. How CoinGecko + Solana are used, one slide each (30s)

## Dec 15: submit (buffer day, no new features)

- [ ] Fresh `git clone` → follow README → works
- [ ] `git log -p | grep -i "CG-\|secret"` shows no keys ever committed (if one was: rotate it)
- [ ] Every data screen shows "Data by Coingecko API"
- [ ] Post on X tagging **@coingecko_api** and **@superteam** with the video + link
- [ ] Submit on **Superteam Earn**, Consumer apps track, with repo, live URL, video, X post
- [ ] Submitted before 12:00 UTC ✅
