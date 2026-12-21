# Base probe — CoinGecko onchain API (Phase 0)

Run on 21 Dec 2026, ~22:40 UTC, against the Pro API (`pro-api.coingecko.com/api/v3/onchain`, network `base`).

**Verdict: go.** Holder data works on Base. Top holders, holder count, top-10 distribution and the 7-day holder chart all came back for live tokens. Brand-new tokens give partial data, which we show as `unknown`.

## Tokens probed

| Label | Token | Address | Pool age | Liquidity |
|---|---|---|---|---|
| Trending | QUADRA | `0xb200000000000000000000bdb78b7b145fb15d7f` | ~4 weeks | $280k |
| Brand-new | LIANG | `0xf265981f9c0a60a148aee0ece8c0e8a9fd921915` | minutes | $122k |
| Established | AERO | `0x940181a94a35a4569e4529a3cdfb74e38fd98631` | 2023 | $2.4M |
| Established | DEGEN | `0x4ed4e862860bed51a9570b96d89af5e1b0efefed` | 2024 | $282k |
| Established | BRETT | `0x532f27101965dd16442e59d40670faf5ebb142e4` | 2024 | $413k |

## Endpoints

| Endpoint | Result on Base |
|---|---|
| `trending_pools?include=base_token` | 200, 20 pools, with `pool_created_at`, `reserve_in_usd`, base token symbol |
| `new_pools?include=base_token` | 200, 20 pools. Many are seconds old with `reserve_in_usd` `0.0` or `null`; the Packs filter (≥ $5,000) is needed |
| `tokens/{addr}/info` | 200 for all 5 |
| `tokens/{addr}/top_holders?holders=10` | 200 for all 5; `rank, address, label, amount, percentage, value` (USD) |
| `tokens/{addr}/holders_chart?days=7` | 200; ~550–630 points over 7 days for established tokens; **empty list** for the brand-new token |
| `tokens/{addr}?include=top_pools` | 200; pools with `pool_created_at`, `reserve_in_usd`, `volume_usd`, `transactions` |
| `pools/{pool}/trades` | 200; `kind` (buy/sell), `volume_in_usd`, `tx_from_address`, `is_anomalous`; sell pressure works as on Solana |

## Fields in `info`

| Field | What came back | Use |
|---|---|---|
| `holders.count` | number; **`null` for the brand-new token** | holders → `unknown` when null |
| `holders.distribution_percentage.top_10` | always present. It **includes LPs and contracts** (AERO 91.9%, new token 100%) | don't use for the verdict; compute top-10 ex-LP from `top_holders` |
| `developer_address`, `developer_holding_percentage` | `null` for 4 of 5; BRETT `0x46f6…2b45`, `0.0` | developer check is `unknown` most of the time |
| `is_honeypot` | `false`, or the **string** `"unknown"` (QUADRA). Type is `boolean \| "unknown"` | `true` → fail, `false` → pass, `"unknown"` → unknown |
| `mint_authority`, `freeze_authority` | `null` (Solana-only fields) | not usable on Base; use the RPC checks from Phase 2 |
| `gt_score`, `gt_score_details`, `gt_verified` | present | not in the verdict (opaque score) |
| tax / blacklist / owner / proxy | **not returned** | RPC checks (owner, EIP-1967 slot, mint selector); tax and blacklist stay `unknown` |

## Holder labels on Base (important for Phase 1/2)

Our code treats only `label === "LP"` as a pool (`src/lib/cloth/metrics.ts:33`, `src/lib/risk.ts:85,122`). On Base, pools carry other labels:

- `LP`: a plain pool (new token, 97.7%)
- `PoolManager`: the **Uniswap v4 singleton** that holds every v4 pool's tokens (QUADRA #1, 6.9%)
- `Volatile AMM - USDC/AERO (VAMM-USDC/AERO)`: an Aerodrome pool

Other labels seen: `Voting Escrow` (AERO, 90.2%: locked veAERO), `Voter`, `Foundation`, `OtcVesting`, `Cold Wallet`, `Hot Wallet` (exchanges).

Consequences:
1. **Base needs its own pool-label matcher** (`LP`, `PoolManager`, `… AMM …`, likely `Slipstream`/`CL` pools too; extend as we see them). Keep the Solana path at exactly `"LP"` so Solana cloths don't change.
2. **Locked or protocol contracts count as wallets.** AERO's top-10 ex-LP is ~91% because of Voting Escrow, so it would be "High risk" and so would the "biggest wallet > pool" check. That's honest by our rules (one contract holds 90%). **Decided (21 Dec): labelled locking/vesting contracts (`Voting Escrow`, `OtcVesting`, …) count like any other holder and still fail.** Only pool labels are excluded. The holder's label may be shown next to it, but it never changes the flag.

## Brand-new tokens

For a token minutes old, `holders.count` and the holder chart are empty and the top holders are mostly the pool. Flags must show `unknown` ("not enough data"), never ✓. This matches the Solana rule.

## Not probed yet

- How many trending/new Base pools pass the Packs filter (≥ $5,000, non-stable) at a given time. Check this when building the snapshot.
- Rate cost: one Base reading uses the same 4–5 calls as Solana.

Data by Coingecko API.
