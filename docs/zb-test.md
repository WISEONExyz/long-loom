# Dead Threads: Phase 1 test results

## 1A. Detect a shielded testnet payment

**3 of 3 payments detected, 23 Dec 2026.** Still to do: match these claim codes against the ones the send page recorded.

Read with the treasury's viewing key only, using `scripts/zb/read-deposits.ts`. Each amount was 0.01 TAZ, and each memo
was readable and held a valid claim code and refund address.

| Claim code | Block | Block time (UTC) | Transaction |
|---|---|---|---|
| `0MF39MPRMF5TA428` | 4,777,666 | 22:57:47 | `3faf251ca333a46df72c063a56af018e38acf01b63669b69ed1c1688482fb25b` |
| `ASRZ6TGVJHK84GTY` | 4,777,676 | 23:01:01 | `5befa39f463a2d4bb612f7ebdb8b071c167d6e9e42698f0a2cf0dc2b6574edf4` |
| `E63A9ND9BYKA8JVW` | 4,777,715 | 23:12:11 | `be30b6399ede88810bce6b89829c82eac424f51f5401133f8c17a6723a8e0340` |

All three were also found in the same blocks on `zcash-testnet.chainsafe.dev` and `tee.testnet.unsafe.zec.rocks`.
Scanning about 200 blocks took around 2 seconds. Time from sending to detection: not measured yet.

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
