<img src="public/brand/logo.svg" alt="Long Loom" height="56" />

# Long Loom

**Check before you ape, and keep receipts.** Someone drops a Solana contract address in a group chat. Paste it (or share it, scan it, or send it to the bot) and Long Loom gives you a plain verdict: who holds it, what happens if they sell, whether the creator can still print or freeze, and whether people are selling right now. Watch it for changes, and **seal** today's reading on Solana with your wallet so the shill becomes a permanent receipt.

Built for the Long Tail hackathon (CoinGecko API × Superteam), **Consumer apps** track.

- **Live app:** <https://long-loom.vercel.app> (installable on phones as a PWA)
- **Telegram bot:** [@LONGLOOM_bot](https://t.me/LONGLOOM_bot)
- Every verdict line is a CoinGecko number. **Data by Coingecko API.**

![AVA: whale-heavy, one oversized strip](samples/AVA.png)

## Try it in 2 minutes (judges)

1. Open <https://long-loom.vercel.app/oracle/DKu9kykSfbN5LBfFXtNNDPaX35o4Fv6vJ9FKk7pZpump> (AVA). You get **High risk**: the top 10 wallets hold ~70% (pool excluded), and the top 5 hold several times what the pool can pay out. Below: *If they sell*, *Red flags*, *Safe trade size*, *Who's trading?*, and how past verdicts aged.
2. On Home, type a name instead of an address (e.g. `AVA`): **Copycats** lists every Solana token trading under that name, with which one is listed on CoinGecko.
3. Press **Seal today's reading**, connect Phantom/Solflare/Backpack, and **sign a plain-text message**. No transaction, no fee; the sponsor mints on **Solana devnet**. You get a receipt at `/cloth/<asset>` with *then vs now*, the signature check and **Sign as witness**. (Each token can be sealed once per UTC day; if it's taken, open the existing receipt and witness it.)
4. Press **Watch**, turn on browser alerts or connect Telegram, then **Send a test alert**.
5. Message [@LONGLOOM_bot](https://t.me/LONGLOOM_bot) `/check DKu9kykSfbN5LBfFXtNNDPaX35o4Fv6vJ9FKk7pZpump`.
6. On Android, install the app, then share a Telegram message with an address to **Long Loom**; or use **Scan** on a QR code.

## What it does

| Screen | |
|---|---|
| **Verdict** `/oracle/[token]` | `High risk` / `Caution` / `Lower risk` (never "safe") with the reason, the Kente cloth, *If they sell* (top-5 holders' USD vs pool), red flags (✕ ! ✓ ? + words, never colour only), safe trade size (estimate), *Still alive?*, *Who's trading?*, copycat warning, track record |
| **Copycats** `/copycats?name=` | Every Solana token with that name or ticker: listed on CoinGecko or not, pool age, holders, pool size. Names a "real" one only when exactly one is listed |
| **Seal → Receipt** `/cloth/[asset]` | Wallet-signed seal minted on devnet; receipt leads with **now** vs **then**, a banner if the verdict got worse, signature check, caller + source post, witnesses, "How to verify" |
| **Watch** `/watch` | Up to 10 tokens, no wallet needed. Rules: verdict changes, top 10 above 75%, sells over 65% in an hour, pool drops 30%, holders fall 10% in a week. Alerts by Web Push and Telegram, checked every 15 min, max one per rule per 6 h |
| **Receipts** `/receipts` | Sealed by me, witnessed by me, callers you've sealed, latest seals |
| **Caller record** `/caller/[handle]` | Every seal naming a caller: calls, % High risk when called, median price since, % still alive. Numbers only |
| **Account** `/account` | Wallet, what Long Loom will and won't ask you to sign |
| **Scan** `/scan` | Phones only: camera QR (BarcodeDetector, ZXing fallback) |
| **Share target** `/share` | Installed PWA on Android: a shared message's first Solana address opens its verdict |

## The verdict rules (`src/lib/risk.ts`, pure and unit-tested)

Missing data is **"not enough data"**, never ✓.

- **High risk** if any of: mint authority active ("the creator can print more"), freeze authority set, Token-2022 permanent delegate, top 10 wallets (excluding LP) ≥ 60%, biggest non-LP wallet worth more than the pool, developer > 5%, sells ≥ 80% of the last hour's USD volume (with ≥ 5 trades and ≥ $1,000 traded).
- **Caution** if any other check fails (pool < 1 h old) or two or more warnings (pool < 24 h, turnover ≥ 10× liquidity, holders falling over 7 days, sells ≥ 65%, transfer fee), or the top-10 share isn't known.
- Otherwise **Lower risk**. Every card says *we can't see wallets controlled by the same person*.
- **Safe trade size** (estimate): R = liquidity ÷ 2, size = 0.02 × R ÷ 0.98, 2 significant figures, with 1–2% slippage advice.
- Check with real data (AVA, 7 Dec): top-10 ex-LP 70.6%, top-5 value $4.72M vs pool $742,029 → High risk, ratio ≈ 6.4×, safe size ≈ $7,600 (`npm run test:risk`).

**Track record** (`/api/track-record`): for minted seals at least 24 h old, grouped by the sealed verdict: median price change since, % that lost their pool (< $1,000), % with fewer holders. Built only from sealed receipts (sealed snapshot = then, CoinGecko = now). Under 5 seals per level it shows the count and "not enough sealed readings yet"; nothing is filled in or estimated.

## How CoinGecko API is used

All market data comes from the CoinGecko **on-chain API** (network `solana`), called **server-side only**. The Solana RPC only fills gaps (authorities / Token-2022 extensions when CoinGecko has none).

| Endpoint | Used for |
|---|---|
| `/onchain/networks/solana/tokens/{address}` | symbol, price, 24h volume, liquidity |
| `…/tokens/{address}/info` | holders, top-10 distribution, developer holding, **mint & freeze authority** |
| `…/tokens/{address}/top_holders` | top holders with **USD value and LP labels** (pool not counted as a whale; "if they sell") |
| `…/tokens/{address}/holders_chart?days=7` | 7-day holder trend |
| `…/tokens/{address}/ohlcv/hour` | 24h price change |
| `…/tokens/{address}/pools` | deepest pool, its creation time (pool age) |
| `…/pools/{pool}/trades` | last hour's buys/sells (sell pressure), unique wallets (*Who's trading?*) |
| `/onchain/search/pools?query=` | copycats by name |
| `…/tokens/multi/{addresses}` | copycats, caller records and track record "now" in one call |

The raw responses of each reading are hashed (sha256); the hash and fetch time are sealed on-chain, so a receipt can be traced to its source data. Every screen, card, alert and bot reply shows **Data by Coingecko API**.

## How Solana is used

- **Wallet-signed seals.** The user's wallet signs a plain-text message (`signMessage`, via the Solana wallet adapter: Phantom, Solflare, Backpack, Mobile Wallet Adapter on Android):
  ```
  Long Loom seal
  token: <mint>
  date: <YYYY-MM-DD UTC>
  recipe: <sha256 of the recipe attributes>
  caller: <handle or ->
  source: <link or ->
  nonce: <nonce>
  ```
  The server verifies the ed25519 signature, then a sponsor wallet mints a **Metaplex Core** asset on devnet with **owner = the signer**. The recipe (every number that wove the cloth) and `sealer`, `sealerSig`, `caller`, `callerLink` are stored in the **Attributes plugin with authority None**: nobody, including us, can change them. A seal fits one transaction (checked before anyone signs).
- **Anyone can verify a receipt** from the chain alone: rebuild the message from the asset's attributes and check `sealerSig` against `sealer`: `npm run verify:seal <asset>`.
- **Re-woven from chain.** `/api/meta/[asset]` and `/api/cloth/[asset]` read the recipe back from Solana and re-run the deterministic engine (`src/lib/cloth`, pinned by `ENGINE_VERSION`).
- **Witnesses**: other wallets sign `Long Loom witness / asset / nonce` (stored off-chain, one per wallet per receipt, plain count, never a trust score).
- **Mainnet reads** for mint/freeze authority and Token-2022 extensions (permanent delegate, transfer fee).

**Long Loom only ever asks your wallet to sign plain-text messages starting "Long Loom seal" or "Long Loom witness".** Never a transaction, payment or token approval. The official app is `long-loom.vercel.app` and the official bot is `@LONGLOOM_bot`.

## Run it locally

Requirements: **Node 20.9+**, a Supabase project, a CoinGecko API key (on-chain endpoints), a devnet wallet with a little SOL.

```bash
npm install
cp .env.example .env.local     # fill it in; never commit .env.local
```

| Variable | What | Needed for |
|---|---|---|
| `CG_API_KEY` | CoinGecko API key (server only) | everything |
| `CG_PLAN`, `CG_DEMO_API_KEY` | Set `CG_PLAN=demo` and a free Demo key to run without a paid plan. Holder checks then say "not enough data", and watched tokens are checked in turn, one an hour | the free plan only |
| `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Supabase project (service role is server only) | everything |
| `SOLANA_CLUSTER`, `SOLANA_RPC_URL` | `devnet`, `https://api.devnet.solana.com` | sealing |
| `SPONSOR_SECRET_KEY` | base58 secret key of a **dedicated** devnet wallet that pays mint fees | sealing |
| `SITE_URL` | public URL of the app | links, metadata, alerts |
| `MINT_IP_LIMIT_PER_HOUR`, `MINT_DAILY_CAP`, `IP_HASH_SALT` | abuse limits (IPs are only stored hashed) | sealing |
| `SOLANA_MAINNET_RPC_URL` | optional mainnet RPC (e.g. Helius) for authority checks; falls back to the public endpoint | verdict |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | `npx web-push generate-vapid-keys` | browser alerts |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, `TELEGRAM_WEBHOOK_SECRET` | from @BotFather + a random string | Telegram |
| `CRON_SECRET` | random string; the scheduler sends `Authorization: Bearer <it>` | alerts |

1. **Database:** in Supabase → SQL editor, run `supabase/migrations/001_mints.sql`, then `002_web.sql` (RLS on, service role only).
2. **Sponsor wallet:** fund it at <https://faucet.solana.com> (devnet).
3. `npm run dev` → <http://localhost:3000>. Paste a token address. (For a production run: `npm run build && npm start`.)
4. **Optional, alerts:** call `GET /api/cron/watch` with `Authorization: Bearer $CRON_SECRET` every 15 minutes (cron-job.org or Supabase `pg_cron`). For Telegram, point the bot at the app once it has a public https URL:
   `https://api.telegram.org/bot<TOKEN>/setWebhook?url=<SITE_URL>/api/telegram&secret_token=<TELEGRAM_WEBHOOK_SECRET>`

### Tests

| Command | Checks |
|---|---|
| `npm run test:risk` | verdict rules (AVA fixture, missing data → unknown) |
| `npm run test:watch` | alert rules (crossings, 6 h cooldown, slow pool drain) |
| `npm run check:recipe` | recipe → attributes → recipe gives the identical cloth |
| `npm run test:mint` | mints one cloth on devnet, reads it back from Solana, re-weaves, compares |
| `npm run test:seal` | with `npm run dev` running: signs a seal with a throwaway key, checks a wrong signature is refused, mints, refuses a replay, verifies on-chain |
| `npm run verify:seal <asset>` | verifies any receipt's signature from chain data |
| `npm run typecheck && npm run build` | types (generates Next's route types first) and production build |

## API

| Route | Does |
|---|---|
| `GET /api/reading/[token]` | verdict, reading, metrics, flags, dump risk, safe size, pulse, trading, copycats (JSON, cached 60 s) |
| `GET /api/preview/[token]` | today's card (PNG, also the Open Graph image) |
| `GET /api/copycats?name=` | tokens trading under a name (≤ 15 CoinGecko lookups, cached 10 min) |
| `POST /api/seal/prepare` → `POST /api/seal/submit` | message to sign → verify, mint, receipt |
| `GET /api/mint?token=` | today's seal state |
| `GET/POST /api/witness` | witness count / sign as witness |
| `GET /api/receipts?wallet=` | sealed by, witnessed by, callers |
| `GET /api/caller/[handle]` | a caller's sealed calls and stats |
| `GET /api/track-record` | how past verdicts aged (cached 1 h) |
| `GET/POST/PATCH/DELETE /api/watch`, `POST /api/push/subscribe` | watch list (cookie, no wallet), browser alerts |
| `GET /api/cron/watch` | re-check watched tokens and send alerts (secret) |
| `POST /api/telegram` | bot webhook (secret header) |
| `GET /api/meta/[asset]`, `GET /api/cloth/[asset]` | receipt metadata and image, rebuilt from the on-chain recipe |

## Honest limits

- Seals are on **devnet**. The recipe is immutable on-chain; the image is rendered by this app from it.
- We can't see wallets controlled by the same person (bundles). A "Lower risk" verdict is not an endorsement, and a seal records what the data said, not a recommendation.
- Caller handles and source links are added by whoever sealed; every surface says so and shows numbers only.

## Credits

Kente pattern and Adinkra names are Akan (Asante) cultural heritage; the proverbs are hand-written, not AI-generated. <!-- TODO before submitting: once a Twi speaker has checked src/lib/cloth/reading.ts, credit them here. -->
Fonts: DejaVu (free licence, `fonts/LICENSE-DejaVu.txt`), Bricolage Grotesque, Inter, JetBrains Mono. **Data by Coingecko API.**
