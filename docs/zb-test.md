# Dead Threads: Phase 1 test results

## 1A. Detect a shielded testnet payment

**Passed: 3 of 3 payments detected, 23 Dec 2026.** Each claim code and transaction ID matches what the send page recorded.

Read with the treasury's viewing key only, using `scripts/zb/read-deposits.ts`. Each amount was 0.01 TAZ, and each memo
was readable and held a valid claim code and refund address.

| Claim code | Block | Block time (UTC) | Transaction |
|---|---|---|---|
| `0MF39MPRMF5TA428` | 4,777,666 | 22:57:47 | `3faf251ca333a46df72c063a56af018e38acf01b63669b69ed1c1688482fb25b` |
| `ASRZ6TGVJHK84GTY` | 4,777,676 | 23:01:01 | `5befa39f463a2d4bb612f7ebdb8b071c167d6e9e42698f0a2cf0dc2b6574edf4` |
| `E63A9ND9BYKA8JVW` | 4,777,715 | 23:12:11 | `be30b6399ede88810bce6b89829c82eac424f51f5401133f8c17a6723a8e0340` |

All three were also found in the same blocks on `zcash-testnet.chainsafe.dev` and `tee.testnet.unsafe.zec.rocks`.
Scanning about 200 blocks took around 2 seconds. 

| Claim code | Click to sent (approval included) | Sent, by the page clock (UTC) | Block time (UTC) |
|---|---|---|---|
| `0MF39MPRMF5TA428` | 36 s | 22:57:45 | 22:57:47 |
| `ASRZ6TGVJHK84GTY` | 40 s | 23:01:03 | 23:01:01 |
| `E63A9ND9BYKA8JVW` | 64 s | 23:12:11 | 23:12:11 |

Block times are set by miners, so a few seconds either way means little. The third payment had been read with the viewing key
within 55 seconds of being sent. The first two were not timed. Five earlier attempts were recorded as rejected in the wallet;
none of their codes reached the treasury.

- **Wallet:** Noir 2.3.0 on Testnet, using `zcash-testnet.chainsafe.dev`. The older 1.0.40 build has no NU8 support.
- **Send page:** `/bnb/test-payment`
- **Decoder:** `@ledgerhq/zcash-utils` 2.15.0 (supports NU8), run locally on Windows. Not tested on Vercel yet.
- **Viewing key:** exported from Noir 2.3.0 into `.env.local` as `ZB_TREASURY_VIEWING_KEY`
- **Treasury (testnet):** `utest1dl39t59kdvtg9k3vt9w8egaj69drpkj4pywptzkanutlslphgdw933pnehz69d87tssgvcga2f0jstgnlazkml2rjatlt2kjat5x83wg0rnzc5us0fm6eftq2tehkpnn8dpkgtac99xmtp442rw5u5896nnu0cz8z5lmne8xpss2wtd0`

### Found on 23 Dec 2026

- Testnet runs NU8 (branch ID `42e13092`, active since block 4,726,000).
- `fauzec.com` reported `5d87a8b0beac1f4fb6c63f1dc8b7f7311248019b970bbf3beabfcc65e1e5016f` as confirmed in block
  4,769,499, but that block on the main testnet dates from 21 Dec and doesn't contain it. The faucet is on a separate chain.
- `zcash-faucet` was rejected with "incorrect consensus branch id".
- `faucet.testnet.valargroup.dev` works: two of its payouts were found on the main testnet.

## 1B. Can free BNB nodes return the transactions in `trails.json`?

**Passed, 23 Dec 2026.** Run it again with `node scripts/zb/check-hashes.mjs`.

All 21 hashes were requested with `eth_getTransactionByHash` and `eth_getTransactionReceipt`.

| Node | Transaction + receipt | Use it? |
|---|---|---|
| `bsc-dataseed.bnbchain.org` | 21/21, including 2022 | Yes |
| `bsc-dataseed1.defibit.io` | 21/21, including 2022 | Yes |
| `bsc-dataseed1.ninicoin.io` | 21/21, including 2022 | Yes |
| `bsc-mainnet.public.blastapi.io` | 21/21, including 2022 | Yes |
| `api.zan.top/bsc-mainnet` | 20/21, including 2022; the other hit its rate limit | Spare only |
| `bsc.drpc.org` | 0/21: most transactions, no receipts | No |
| `1rpc.io/bnb` | 0/21: a few transactions, no receipts | No |
| `bsc-rpc.publicnode.com` | 0/21: transactions, but receipts need a token | No |

No node returned only the 2026 hashes. In a one-hash probe, `bsc.meowrpc.com` and
`bsc.blockrazor.xyz` returned nothing for a 2022 transaction; they were not tested further.

### Chain against file

- Every sender and every transaction status matches; so does every receiver and amount the file gives.
  Its BNB amounts are cut to fewer decimals (455.94 is 455.947683... on chain).
- HeroWorld's token, blank in the file, is `0xe0801fdfe1c76272d3ea33cab38bc6f85c59dcc8`
  (`contractAddress` in the launch receipt).
- The dust transfer is 0.000000186745580449 BNB, far below the 0.01 BNB limit.

### Still to confirm in Phase 2

- `poolExitCandidate` hashes exist, succeeded and were sent by the creator. They have not been
  decoded, and the pools have not been checked for being empty.
- The real creator of the `mst-2026` token has not been looked up.

## Phase 2. Trail checker

**43 of 43 tests passed, 24 Dec 2026.** Run them offline with `npx tsx scripts/zb/check-trail.ts`. The chain data is saved in
`src/lib/zb/fixtures/chain.json`; refresh it with `npx tsx scripts/zb/snapshot-trails.ts`.

| Pool | Put in | Left on 24 Dec 2026 |
|---|---|---|
| HeroWorld | 160 BNB | 0.0029 BNB |
| NPDOGE3 | 250 BNB | 0.0019 BNB |
| TAKE-A | 8.2 BNB | 0 |

- HeroWorld and NPDOGE3 were emptied by the creator **selling** far more tokens than the pool held, not by removing liquidity.
- MST was created by `0x5d4cc96d5a0c315f32997c06a81276c55e020004`, not by the attacker. Its pool went from 1,559,893 to
  188,157 USDT in the attack transaction and held 79 USDT on 24 Dec.
- "Drained" means under 1% of what was put in is left. That limit is ours.
- Pools read so far: PancakeSwap V2 against BNB or USDT, and full-range Infinity pools against BNB. Others count as unknown.

## Phase 3. The check page (`/bnb`)

**16 of 16 rule tests passed, 24 Dec 2026** (`npx tsx scripts/zb/check-status.ts`, offline). Opened with live data the same day:

| Token | Status | What the page proves |
|---|---|---|
| HeroWorld | Dead | 455.94 BNB sent back; same main wallet as NewpolitonDoge |
| NewpolitonDoge | Dead | 360.96 BNB sent back; same main wallet as HeroWorld |
| TAKE-A | Dead | 34.91 BNB sent back; linked to TAKE-B |
| TAKE-B | Dead | Linked to TAKE-A by 15.65 BNB |
| MST | Dead | Drained. No creator loop found. |
| FLOKI | Alive | No proven links yet |
| CAKE | Not enough data | No proven links yet (GoPlus gave no sell tax) |

- The pool size is CoinGecko's total for the token. For TAKE-B its single-pool figure still said $14,019 after the pool was emptied on chain.
- Launch senders are found by searching old blocks on one free node, `bsc-mainnet.public.blastapi.io`. If it's down, the page says so.

## Phase 4: sending a tip (24 Dec 2026)

- Page `/bnb/tip`. API: `POST /api/bnb/tips` (checks the proof, gives a claim code), `POST /api/bnb/tips/status` (looks for the deposit), `GET /api/bnb/cron/deposits` (finds deposits from closed pages; needs `ZB_WATCHER_SECRET`).
- Setup: run `supabase/migrations/003_zb.sql` once in the Supabase SQL editor. The server needs `ZB_TREASURY_VIEWING_KEY`. `ZB_TREASURY_ADDRESS` is optional and must belong to that key.
- Offline tests: `npx tsx scripts/zb/check-tips.ts` (16).
- Run against a local stand-in database, live BNB Chain and Zcash testnet: the TAKE pair was accepted, an unrelated pair refused. The three payments from test 1A came out as queued, refund (link already proven) and refund (late).
- The page was driven in Chrome with a pretend Noir. A tip paid from the page with the real Noir and the real database hasn't been done yet.

## Phase 5, part 1: the contract (24 Dec 2026)

- `contracts/zb/TipRegistry.sol`: a public list of proven links. Only the operator adds records, in batches of up to 50, one per token pair. The owner can pause it or replace the operator. It holds no money and refuses to deploy anywhere but BSC testnet (97) or a local test chain.
- It has no field for the Zcash txid, claim code, deposit time or refund address.
- Tests: `cd contracts/zb && forge test` (17, two of them on 1,000 random inputs). Needs Foundry, and `npm install` for OpenZeppelin 5.6.1.
- Not deployed yet.

## Phase 5, part 2: batches and payouts (24 Dec 2026)

- Setup: run `supabase/migrations/004_zb_batches.sql` after 003. Env: `ZB_REGISTRY_ADDRESS`, `ZB_BSC_OPERATOR_KEY` (testnet-only wallet), `ZB_WATCHER_SECRET`, `ZB_ADMIN_SECRET` (24 characters or more), and optionally `ZB_BSC_RPC_URL`.
- One hourly job, on the hour: `GET /api/bnb/cron/batch` with `Authorization: Bearer $ZB_WATCHER_SECRET`. It finds deposits every time and publishes only in the hour after 00:00 and 12:00 UTC, taking tips claimed at least an hour before. It replaces the separate deposit job.
- `/bnb/admin`: what's owed, a demo button that publishes now, and a place to note each payout. Payouts are sent by hand from Noir. The reward is 0.01 TAZ on top of the deposit.
- Offline tests: `npx tsx scripts/zb/check-batch.ts` (8).
- Run against a local chain with the real contract and a stand-in database (34 checks): two runs at once made one transaction; a lost transaction was sent again, not twice; a used nonce, a paused contract and an abandoned run all put tips back in the queue.
- Not done yet: deploying to BSC testnet, and a payout with real TAZ.

## Phase 6: the cloth (24 Dec 2026)

- `src/lib/zb/cloth.ts` draws one thread per token. Colours and patterns come from the token's address. A link that was published before us, or that's on the BSC testnet record, turns both threads dark and joins them with a red line. A link we only show on a token page (the TAKE pair, until its tip is recorded) stays bright.
- Image: `GET /api/bnb/cloth` (PNG, cached 60 seconds), shown on `/bnb` with a download button. If the database can't be read it returns an error, never a cloth with links missing.
- Offline tests: `npx tsx scripts/zb/check-cloth.ts` (6). One compares the drawing with a saved hash, so an accidental change to the look fails.
- Run against a local chain: a queued tip changed nothing; publishing its batch turned the TAKE threads dark.
