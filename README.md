<img src="public/brand/logo.svg" alt="Long Loom" height="56" />

# Long Loom

**Check before you ape, and keep receipts.** Someone drops a Solana contract address in a group chat. Paste it (or share it, scan it, or send it to the bot) and Long Loom gives you a plain verdict: who holds it, what happens if they sell, whether the creator can still print or freeze, and whether people are selling right now. Watch it for changes, and **seal** today's reading on Solana with your wallet so the shill becomes a permanent receipt.

Built for the Long Tail hackathon (CoinGecko API × Superteam), **Consumer apps** track.

- **Live app:** <https://long-loom.vercel.app> (installable on phones as a PWA)
- **Telegram bot:** [@LONGLOOM_bot](https://t.me/LONGLOOM_bot)
- **New, on BNB Chain:** [Dead Threads](#dead-threads-bnb-chain), private tips about linked tokens, paid in shielded ZEC (test coins)
- Every verdict line is a CoinGecko number. **Data by Coingecko API.**

![AVA: whale-heavy, one oversized strip](samples/AVA.png)

## Try it in 2 minutes (judges)

1. Open <https://long-loom.vercel.app/oracle/DKu9kykSfbN5LBfFXtNNDPaX35o4Fv6vJ9FKk7pZpump> (AVA). You get a plain verdict with the reason for it. Below: *Red flags*, *Safe trade size*, *Who's trading?*, and how past verdicts aged. The live site runs on CoinGecko's free plan, which has no holder list, so checks that need one say "not enough data" and *If they sell* is left out.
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

**Since 24 Dec 2026 the live site uses the free Demo plan** (`CG_PLAN=demo`). Rows marked † need a paid plan. Without them the verdict says "not enough data" for those checks, never guesses, and never goes below Caution. Watched tokens are then checked in turn, one an hour, instead of every 15 minutes.

All market data comes from the CoinGecko **on-chain API** (network `solana`), called **server-side only**. The Solana RPC only fills gaps (authorities / Token-2022 extensions when CoinGecko has none).

| Endpoint | Used for |
|---|---|
| `/onchain/networks/solana/tokens/{address}` | symbol, price, 24h volume, liquidity |
| `…/tokens/{address}/info` | holders, top-10 distribution, developer holding, **mint & freeze authority** |
| `…/tokens/{address}/top_holders` † | top holders with **USD value and LP labels** (pool not counted as a whale; "if they sell") |
| `…/tokens/{address}/holders_chart?days=7` † | 7-day holder trend |
| `…/tokens/{address}/ohlcv/hour` † | 24h price change |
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
| `CG_API_KEY` | paid CoinGecko API key (server only) | everything, unless you use the free plan below |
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

## Dead Threads (BNB Chain)

**Follow the money. Prove it privately. Get paid in shielded ZEC.**

People who launch and drain tokens often do it again under a new name. The proof is public, but whoever points it out may not want to be found. Dead Threads lets anyone prove that two BNB Chain tokens are linked, with a small deposit paid in shielded Zcash.

Built for the BNB Chain Privacy Hackathon, track *Shielded Labs x NoirWallet: Bringing ZEC to BNB Chain*.

> **Test coins only.** Token data is read from BNB **mainnet**. Every payment is on **Zcash testnet** and every record on **BSC testnet**. TAZ and test BNB have no value.
>
> **Status:** the pages are live at <https://long-loom.vercel.app/bnb>. The contract is on BSC testnet at [`0x7016c05a055C99dCAd4ba8F9d40a2EAC323A0BD4`](https://testnet.bscscan.com/address/0x7016c05a055C99dCAd4ba8F9d40a2EAC323A0BD4). No tip has gone from form to payout with real testnet coins yet.

![The cloth: five strips, two of them dark and joined by a red line](docs/dead-threads-cloth.png)

*The cloth: one strip per token. A proven link turns both strips dark. This one shows HeroWorld and NewpolitonDoge, a case first published by ISACA in 2022.*

### How it works

1. **Check** (`/bnb`): paste a BNB Chain token. See whether it's Dead, Dying or Alive, and any money trail we can prove, with every transaction linked.
2. **Prove** (`/bnb/tip`): enter two tokens and up to 8 BNB transactions. The proof is checked against BNB Chain **first**, so a failed one costs nothing.
3. **Pay:** a proven link gets a claim code. The tipster sends 0.01 TAZ from the [Noir wallet](https://github.com/NoirWallet/noir-wallet) with the code and a refund address in the encrypted memo. The server spots the payment with a **viewing key**, which can read deposits but can't spend them.
4. **Record:** tips are published to a contract on BSC testnet at 00:00 and 12:00 UTC, in random order. Only the first proof of each pair counts.
5. **Payout:** the owner sends back the deposit plus 0.01 TAZ, by hand, in shielded ZEC. No spending key is ever on the server.

**Why ZEC?** A new BNB wallet needs BNB for fees, and that funding can lead back to the tipster. A shielded payment doesn't show who paid, and the tipster never needs a BNB wallet.

### Try it

Open <https://long-loom.vercel.app/bnb>, or <http://localhost:3000/bnb> after `npm run dev`. Checking tokens needs no keys at all.

| Token | What you'll see |
|---|---|
| [HeroWorld](https://bscscan.com/token/0xe0801fdfe1c76272d3ea33cab38bc6f85c59dcc8) `0xe0801fdfe1c76272d3ea33cab38bc6f85c59dcc8` | A money loop: the creator sent 455.94 BNB back to the wallet that funded it. The same wallet was behind a second drained token. First published by ISACA in 2022 |
| `0x26bcb55d9caa9a8ac3e2ec2ce087f77999573395` | Fake token using the Supertake name (TAKE), according to user reports. Its creator and the creator of `0xaa3a09a505ca3a11db6c14f89e7bab39bb0fa9f1`, a second one, are linked by a 15.65 BNB transfer |
| MST `0x9734885b8c150ada3a76efcdb75c5c5e2a7f4caf` | "Drained. No creator loop found." An outside wallet took most of the pool, and we don't blame the creator for it |

To send a tip, finish the setup below. You need desktop Chrome with Noir **2.3.0 or newer** set to Testnet, and free TAZ from <https://faucet.testnet.valargroup.dev>. Older Noir builds don't support the current testnet rules (NU8).

### What counts as proof (`src/lib/zb/trail.ts`, pure and tested)

Two tokens are linked if either is true:

- **Direct transfer:** the wallet that created one sent 1 BNB or more to the wallet that created the other.
- **Same main wallet:** one wallet paid both creators before launch, got at least as much back from each, and both pools are now empty.

Failed transactions, transfers under 0.01 BNB and known exchange wallets don't count. Addresses are always compared in full, because lookalike addresses are a common trick. We describe transactions, never people.

### What's private, and what isn't

| | Who can see it |
|---|---|
| Who paid, how much, and the memo | Hidden on the Zcash chain. Our server can read the amount and memo |
| The tip, the deposit and the refund address | **Our server can see all three** |
| The two tokens and the BNB transactions | Public, once recorded |
| Claim code, Zcash transaction ID, deposit time, refund address | Never written to BNB Chain or shown on public pages |

This makes a tipster **harder to link** to a tip. It doesn't hide an internet address from us, our host or the wallet's server. When a batch holds only a few tips, timing can still give a hint.

### The BNB Chain × Zcash front end

One codebase, two front ends. Set `NEXT_PUBLIC_EDITION=zec` and redeploy to get the hackathon version: Dead Threads is the home page, the look is Iris Violet and Lavender Mist with green for anything shielded or connected, set in Instrument Sans, the Solana check moves to `/solana`, and **Connect wallet** opens one window with Zcash wallets (Noir) and Solana wallets. Leave it unset and Long Loom on Solana is as it was. It's read at build time, so changing it needs a new build. It also turns on the pages behind `NEXT_PUBLIC_ZB_ENABLED`.

If you run both as separate Vercel projects on one database, set `CRON_SECRET` and `ZB_WATCHER_SECRET` on only one of them, so the hourly job in `vercel.json` runs once. The other answers it with 401.

### Set it up

These come on top of the settings above. None of them is needed to run Long Loom.

| Variable | What |
|---|---|
| `NEXT_PUBLIC_ZB_ENABLED` | `1` shows the pages and nav link on a deploy. In local dev the pages are always on |
| `CG_DEMO_API_KEY` | free CoinGecko Demo key, for pool sizes. Without it, status reads "Not enough data" |
| `ZB_TREASURY_VIEWING_KEY`, `ZB_TREASURY_ADDRESS` | your treasury's testnet viewing key (`uviewtest1…`) and its address (`utest1…`). **Set both, from the same wallet**: the default address is ours, and your key can't see payments to it |
| `ZB_REGISTRY_ADDRESS`, `ZB_BSC_OPERATOR_KEY` | the contract, and the testnet-only wallet that writes to it |
| `ZB_WATCHER_SECRET` | random string for the hourly job |
| `ZB_ADMIN_SECRET` | password for `/bnb/admin`, at least 24 characters |
| `ZB_LIGHTWALLETD_URL`, `ZB_BSC_RPC_URL` | optional: other testnet nodes |

1. **Database:** after the two files above, run `003_zb.sql`, then `004_zb_batches.sql`.
2. **Contract:** with [Foundry](https://getfoundry.sh) installed, deploy from `contracts/zb`. It asks for the deployer's key, and refuses any chain but BSC testnet or a local one:
   ```bash
   forge create TipRegistry.sol:TipRegistry --rpc-url https://bsc-testnet-rpc.publicnode.com \
     --interactive --broadcast --constructor-args <owner address> <operator address>
   ```
3. **Hourly job:** on Vercel, `vercel.json` already schedules it; just set `CRON_SECRET`. Elsewhere, call `GET /api/bnb/cron/batch` on the hour with `Authorization: Bearer $ZB_WATCHER_SECRET`. It finds deposits every time, and publishes only after 00:00 and 12:00 UTC.
4. **Payouts:** `/bnb/admin` lists what's owed. Pay from Noir, then paste the transaction ID. "Demo: publish a batch now" skips the wait.

### Tests

| Command | Checks |
|---|---|
| `npx tsx scripts/zb/check-trail.ts` | 43 on real saved transactions: loops, links, lookalike dust, and every loop with one transaction removed |
| `npx tsx scripts/zb/check-tips.ts` | 16 on proof checking and deposits: late, wrong amount, paid twice, second proof of the same link |
| `npx tsx scripts/zb/check-status.ts`, `check-batch.ts`, `check-cloth.ts`, `check-memo.ts` | status limits, batch times and amounts, same data gives the same cloth, memo format |
| `cd contracts/zb && forge test` | 17 on the contract, two of them with 1,000 random inputs |

**Shielded payments we've detected with the viewing key alone**, on Zcash testnet (3 out of 3, 23 Dec 2026; details in [`docs/zb-test.md`](docs/zb-test.md)):
[`3faf251c…`](https://testnet.cipherscan.app/tx/3faf251ca333a46df72c063a56af018e38acf01b63669b69ed1c1688482fb25b),
[`5befa39f…`](https://testnet.cipherscan.app/tx/5befa39f463a2d4bb612f7ebdb8b071c167d6e9e42698f0a2cf0dc2b6574edf4),
[`be30b639…`](https://testnet.cipherscan.app/tx/be30b6399ede88810bce6b89829c82eac424f51f5401133f8c17a6723a8e0340)

### Limits of Dead Threads

- **No proven link is not the same as safe.** We only know links someone has proven.
- Only plain BNB transfers count. Money moved through exchanges, bridges, contracts or other coins isn't followed.
- Someone can switch to a new wallet. We catch repeat wallets only.
- The list of exchange wallets is short and made by hand, so a missing one could create a false link.
- Rewards come from a small pool of test ZEC. Launchpads or token communities could fund real ones, but none has agreed to.
- **Never send an unfixed security hole as a tip.** Publishing one could help a thief.

## Honest limits

- Seals are on **devnet**. The recipe is immutable on-chain; the image is rendered by this app from it.
- We can't see wallets controlled by the same person (bundles). A "Lower risk" verdict is not an endorsement, and a seal records what the data said, not a recommendation.
- Caller handles and source links are added by whoever sealed; every surface says so and shows numbers only.

## Credits

Kente pattern and Adinkra names are Akan (Asante) cultural heritage; the proverbs are hand-written, not AI-generated. <!-- TODO before submitting: once a Twi speaker has checked src/lib/cloth/reading.ts, credit them here. -->
Fonts: DejaVu (free licence, `fonts/LICENSE-DejaVu.txt`), Bricolage Grotesque, Inter, JetBrains Mono. **Data by Coingecko API.**
