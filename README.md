# Kente Oracle

**Paste any Solana token. Get a Kente cloth and an Akan proverb that read who holds it, how it's moving, and whether a few wallets control it. Seal today's reading on Solana as a permanent, tamper-proof record.**

Built for the Long Tail hackathon (CoinGecko API × Superteam) — Consumer apps track.

![AVA — whale-heavy, one oversized strip](samples/AVA.png)

## Why

Most Solana tokens are new, thin and concentrated. Holder charts are unreadable to most people. A cloth isn't: when ten wallets hold most of a token, one strip of the cloth grows huge and lopsided, and the proverb says so plainly — *Obaakofo Mmu Man: one person does not rule a nation.*

Sealing turns each day's reading into a dated on-chain record. If the token collapses later, the cloth is the receipt of what its holder base looked like that day.

## How the cloth reads the data

| Data (CoinGecko API) | In the cloth |
|---|---|
| Holder count | Number of strips sewn together (5 / 7 / 9 / 11) |
| 24h price change | Colours, using traditional Kente meanings: gold & green rising, red & black falling, blue calm |
| 24h volume ÷ liquidity | How busy the weave is |
| Top-10 holders' share (liquidity pool excluded) | Symmetry: balanced → slightly uneven → one oversized strip above 60% |
| 7-day holder trend | Edges: clean border when growing, frayed fringe when holders leave |
| Developer holding above 5% | One black thread through every strip |

Every card also states the number behind its proverb in plain English.

## How Coingecko API is used

All market data comes from the CoinGecko on-chain API (Analyst plan), network `solana`, called **server-side only**:

| Endpoint | Used for |
|---|---|
| `/onchain/networks/solana/tokens/{address}` | symbol, price, 24h volume, liquidity |
| `/onchain/networks/solana/tokens/{address}/info` | holder count, top-10 distribution, developer holding |
| `/onchain/networks/solana/tokens/{address}/top_holders` | individual top holders and **LP labels** (so the liquidity pool isn't counted as a whale) |
| `/onchain/networks/solana/tokens/{address}/holders_chart?days=7` | 7-day holder trend |
| `/onchain/networks/solana/tokens/{address}/ohlcv/hour` | 24h price change (hourly candles — new tokens have too few daily candles) |

Responses are hashed (sha256). The hash and fetch time are sealed on-chain with each reading, and the raw responses are kept privately, so any sealed reading can be traced to its source data. Every screen and every card shows **Data by Coingecko API**.

## How Solana is used

- **Data:** every token is a Solana SPL token, read through CoinGecko's Solana on-chain data.
- **Sealing:** "Seal today's reading" mints a **Metaplex Core** asset. The full recipe — date, token, and every number that wove the cloth (14 values + provenance, ~400 bytes) — is stored **on the asset itself** in the Attributes plugin, with the plugin authority set to **None**, so nobody (including us) can ever change it.
- **Re-weaving from chain:** the NFT's metadata and image are not stored files. `/api/meta/[asset]` and `/api/cloth/[asset]` read the recipe back from Solana and run the open-source, deterministic engine (`src/lib/cloth`, pinned by `ENGINE_VERSION`). Anyone can re-weave any sealed cloth from on-chain data alone.
- **Gas-free for users:** a sponsor wallet pays all fees. No wallet is needed; if one is connected, the cloth is sent to it, otherwise it goes to the public gallery wallet.
- **One seal per token per UTC day**, with per-IP rate limits and a global daily cap.

Honest scope: the *recipe* is immutable on-chain. The image is rendered by this app from that recipe; the asset's update authority is held by the sponsor until mainnet launch (see `CHECKLIST.md`).

## Run it

Requirements: Node 20+, a Supabase project, a CoinGecko API key, a funded devnet wallet.

```bash
npm install
cp env.example .env.local        # then fill it in (never commit .env.local)
```

| Variable | What |
|---|---|
| `CG_API_KEY` | CoinGecko API key (server only) |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Supabase project |
| `SOLANA_CLUSTER`, `SOLANA_RPC_URL` | `devnet` + `https://api.devnet.solana.com` |
| `SPONSOR_SECRET_KEY` | base58 secret key of a **dedicated** sponsor wallet (server only) |
| `SITE_URL` | public URL of the app |
| `MINT_IP_LIMIT_PER_HOUR`, `MINT_DAILY_CAP`, `IP_HASH_SALT` | abuse limits |

1. In Supabase → SQL editor, run `supabase/migrations/001_mints.sql`.
2. Fund the sponsor wallet: <https://faucet.solana.com> (devnet).
3. Check the chain round-trip: `npm run test:mint` — mints one cloth on devnet, reads the recipe back from Solana, re-weaves it, and confirms it's identical.
4. `npm run dev` → <http://localhost:3000>

Other scripts: `npm run samples` (renders sample cards to `samples/`), `npm run check:recipe` (offline recipe round-trip test).

## API

| Route | Does |
|---|---|
| `GET /api/preview/[token]` | today's live cloth (PNG) before sealing |
| `GET /api/mint?token=` | today's seal state: `sealed` / `in_progress` / `open` |
| `POST /api/mint` `{ token, owner? }` | seals today's reading (or returns the existing seal) |
| `GET /api/meta/[asset]` | NFT metadata, rebuilt from the on-chain recipe |
| `GET /api/cloth/[asset]` | NFT image, re-woven from the on-chain recipe |

## Credits

Kente pattern and Adinkra names are Akan (Asante) cultural heritage. <!-- TODO before submitting: once a Twi speaker has checked src/lib/cloth/reading.ts, credit them here. -->
 Fonts: DejaVu (free licence, `fonts/LICENSE-DejaVu.txt`). Data by Coingecko API.
