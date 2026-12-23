# UPDATE: Dead Threads (private tips about rug pulls, paid in shielded ZEC)

> For the coding agent. Read the whole file before changing anything. `AGENTS.md` still applies.
> **This replaces every earlier UPDATE.md**, including the version that funded a BNB wallet with ZEC. Don't build that one.
> Test data is in `trails.json`. Save it as `src/lib/zb/fixtures/trails.json`.

## What we're building

**"See a rug coming. Prove it privately. Get paid in shielded ZEC."**

1. **Check:** paste a BNB Chain token. See its status and any proven money loop behind it.
2. **Tip:** someone proves two tokens are linked, using public BNB transactions, and sends a small shielded ZEC deposit.
3. **Verify:** our code checks those transactions against BNB Chain itself.
4. **Record:** the link is written to BNB testnet and shown on both tokens.
5. **Pay:** the owner returns the deposit plus a reward, in shielded ZEC.

- **Event:** BNB Chain Privacy Hackathon, track "Shielded Labs x NoirWallet: Bringing ZEC to BNB Chain"
- **Deadline:** 15 Jan 2027, 23:59 UTC (16 Jan, 00:59 Lagos). **Submit on 14 Jan.**
- **Judged on:** functionality, practical ZEC adoption, value to BNB Chain, user experience, adoption potential
- **Needed:** codebase, app website, X post, video pitch, and proof of the ZEC flow (transaction hashes)
- **Budget: $0.** Token data is read from BNB **mainnet**. Every payment and every write uses **testnet**.

**Why ZEC is needed:** a new BNB wallet needs BNB for fees, and that funding can lead back to the tipster. Shielded ZEC avoids that trail.

---

## Rule 0: do not break Solana

1. Work on branch `zec-bnb`, with Vercel preview deploys. Don't merge to `main` without the owner's yes.
2. New code lives only in `src/lib/zb/**`, `src/app/bnb/**`, `src/app/api/bnb/**`, `contracts/zb/**`, `scripts/zb/**`, and one new migration, `010_zb.sql` (use the next free number).
3. **Never change** `src/lib/cloth/**`, `src/lib/solana.ts`, `src/lib/seal.ts`, `ENGINE_VERSION`, existing migrations or existing API routes. Importing from them is fine.
4. New tables start with `zb_`. New env vars start with `ZB_`. The app must build and run with none of them set.
5. The only shared file you may touch is the nav: one link, hidden unless `NEXT_PUBLIC_ZB_ENABLED=1`.
6. Pin new packages. Don't upgrade existing ones.

Before starting, run `npm run samples` on `main` and save the output outside the repo. After every phase:

```bash
npx tsc --noEmit
npm run check:recipe
npm run build
npm run samples                    # must match the saved copy exactly
git diff --name-only main...HEAD   # only the paths above, the nav, package files, docs
```

If anything fails, stop and fix it first.

---

## Separate job, due 31 Dec: keep Solana working on the free CoinGecko plan

The free Analyst access ends 31 Dec. The live Solana app then loses the individual top-holder list. Do this on its own branch, `fix/coingecko-demo`, from `main`. It is the one approved exception to Rule 0. Show the owner the diff.

- [ ] List every CoinGecko endpoint the app uses, and mark which ones the Demo plan includes
- [ ] Add `CG_PLAN=demo|pro`, defaulting to today's behaviour. Demo has its own base URL and header.
- [ ] Holder list missing: show "not enough data". Never guess.
- [ ] CoinGecko's ready-made top-10 share may include the pool. Don't feed it into our 60% rule. Show it separately as "Top 10 wallets, may include the pool".
- [ ] Demo allows 10,000 calls a month. Slow down the watch job and cache.
- [ ] Old receipts must still open

---

## Phase 1: two tests before any UI

### 1A. Can we detect a shielded testnet payment? (about two working days)

| Thing | Where |
|---|---|
| Noir extension | GitHub `NoirWallet/noir-wallet`, Releases, **2.3.0 or newer**, set to Testnet in Developer Settings. The old `-testnet.zip` builds (1.0.40) don't support NU8. |
| Noir testnet server | Add `https://zcash-testnet.chainsafe.dev` as a custom RPC while Noir's default (`zcash-wallet-grpc-testnet.deltarpc.com`) is down |
| Noir SDK | `@noir-wallet/sdk`, docs at https://docs.zknoir.com/noir-sdk-integration |
| Free test ZEC (TAZ) | https://faucet.testnet.valargroup.dev (0.125 TAZ per connection per 24 hours). On 23 Dec, `fauzec.com` was on a separate chain and `npx zcash-faucet` was still using pre-NU8 rules, so don't use either until rechecked. |
| Testnet wallet that watches a viewing key | `anukulpandey/zcash-testnet-wallet` (MIT) |
| Public testnet server | `testnet.zec.rocks` |
| Testnet explorer | https://testnet.cipherscan.app |

Trust their docs over this file. **NU8** is active on testnet (since block 4,726,000, branch ID `42e13092`) and new Sapling deposits are frozen there, so use `utest1` addresses. Every wallet, faucet and decoder must support NU8. Before trusting a "confirmed" payment, look up its txid on the main testnet.

- [ ] Treasury testnet wallet made. Seed stays off the server and out of git. The app only gets the **viewing key**.
- [ ] Bare page: connect Noir, send 0.01 TAZ with a memo
- [ ] Detect it. First try by txid (the page already has it) and decrypt with the viewing key. If that fails, run the watching tool on the owner's laptop.
- [ ] Amount and memo both match, **three times out of three**
- [ ] Write results, timings and txids to `docs/zb-test.md`

### 1B. Can a free BNB node still return these transactions? (about an hour)

- [ ] For every hash in `trails.json`, call `eth_getTransactionByHash` and `eth_getTransactionReceipt` on at least two free public BNB mainnet nodes
- [ ] Record which nodes return the 2022 hashes and which return only the 2026 ones
- [ ] Confirm sender, receiver and amount match the file. If the file is wrong, trust the chain and tell the owner.
- [ ] Don't scrape BscScan. It runs a bot check.

**Stop and report to the owner.**

- 1A fails: the project doesn't work as planned. Don't fake it. Ask in the BNB Hack Telegram or the Zcash Discord.
- 1B fails for 2022 only: use TAKE as the live example, and show HeroWorld as a saved, labelled example.

---

## Phase 2: the trail checker

`src/lib/zb/trail.ts`: a pure function that takes transactions already fetched and returns a result. Network calls live in a separate file. Write the tests first.

### Rule A: a money loop

All must be true:

1. **In:** the main wallet sent BNB to the creator, directly or through **one** middle wallet, before the pool was opened
2. **Launch:** the creator launched the token. Read the creator from the `from` of the launch transaction, and the token from its receipt.
3. **Back:** after the launch, the creator sent BNB to the same main wallet, at least as much as it received from it
4. **Drained:** the token's pool is now close to empty

A loop without step 4 is **not** a warning. An honest developer can fund a token and take money out. Show it as "Money loop, pool still open" in a neutral colour.

### Rule B: a link between two tokens (this is what a tip proves)

Either:

- **Same main wallet:** both tokens pass Rule A with the same main wallet, or
- **Direct transfer:** one creator sent the other 1 BNB or more

### Always

- **Ignore transfers under 0.01 BNB.** Scammers send specks from lookalike addresses, and these must not create links.
- **Compare full addresses.** Never match on the first and last characters.
- **Exclude known exchange and bridge wallets**, from a small list kept in the repo. Don't use a transaction-count limit: HeroWorld's main wallet has over 3,600 transactions and is a true case.
- Failed transactions don't count.
- Only plain BNB transfers count in this version. Say so on the page.

### Tests that must pass

| Case in `trails.json` | Expected |
|---|---|
| `heroworld-2022` | Loop found |
| `npdoge3-2022` | Loop found, same main wallet as HeroWorld |
| `take-a-2026` | Loop found, including the middle wallet |
| `heroworld-to-npdoge3` | Linked: same main wallet |
| `take-a-to-take-b` | Linked: 15.65 BNB between creators |
| `dustTraps` | Ignored |
| `mst-2026` | **"Drained. No creator loop found."** Must never be called a creator rug. |
| Any loop with one hash removed | Not proven |
| Any loop with the pool still full | Not a warning |

**Still to confirm:** `poolExitCandidate` hashes are likely exits, based on their order and label only. Decode them, and confirm each pool is empty, before a test depends on it. For `mst-2026`, look up the real token creator yourself.

---

## Phase 3: the check page (`/bnb`)

Paste a token. Show:

1. **Status:** Dead, Dying, Alive, or Not enough data
2. **What we can prove:** loops and links, each with its BscScan transaction links
3. **What we can't see**

| Status | When (first match wins) |
|---|---|
| **Dead** | Pool under $1,000 and no trades in 24h, or the token can't be sold |
| **Dying** | Pool under $10,000, or sell tax 10% or more |
| **Alive** | Neither, and we have the data to say so |
| **Not enough data** | Anything needed is missing |

- Free sources: CoinGecko Demo (network `bsc`) and GoPlus (chain `56`). GoPlus taxes run 0 to 1. An empty value means unknown, not zero. Cache for at least 10 minutes.
- These limits are our own choice. Say so on the page.
- **Repeat wallet warning:** if the token's creator or main wallet is already in our proven list, show "The wallet behind this token was behind N drained tokens" with the proof.
- We only know wallets that someone has proven. **"No match" must never read as safe.** Show: "No proven links yet. That is not the same as safe."
- Tokens made on a launchpad can list the launchpad as creator. Use the sender of the launch transaction.

---

## Phase 4: send a tip

**The form takes only:** token A, token B, and up to 8 BNB transaction hashes. No name, no email, no free text, no uploads.

1. The code checks the proof **first**. A failed proof costs the tipster nothing.
2. If it passes, show a random claim code and the deposit (0.01 TAZ).
3. The tipster presses and holds for 2 seconds, then approves in Noir. The memo holds the claim code and the shielded address for the refund. Keep it under 512 bytes.
4. We detect the payment and match the code, amount and expiry (30 minutes).
5. The tip is queued.

- Only the **first** proof of each link is paid. Put a unique key on the token pair, whatever order they come in.
- Unique keys on the claim code and the Zcash txid too
- Limit requests per IP. Don't store IPs with tips.
- Space and Enter must work for the hold. Respect `prefers-reduced-motion`, and offer a normal confirm button.
- No Noir, or on a phone: checking still works in full. Explain that tipping needs desktop Chrome.

**Never accept** reports of unfixed security holes. Publishing one could help a thief. Say so on the form.

---

## Phase 5: record and pay

**Contract `contracts/zb/TipRegistry.sol`, BSC testnet (97) only**

- `recordBatch(...)`: operator only. Stores a random tip ID, both token addresses, and a hash of the proof.
- One record per token pair, a pause switch, and events. Start from OpenZeppelin, with tests.
- **Never put on BNB Chain:** the Zcash txid, claim code, deposit time or refund address

**Batching:** publish at fixed times, not when a tip arrives. Posting straight away would link the record to the deposit. For the video, a button may run a batch early, labelled "demo".

**Payout:** the owner sends it **by hand** from Noir, to the shielded address in the memo. No spending key ever goes on the server. An admin page lists what's due and stores the payout txid. The public page says "Paid", without the txid.

---

## Phase 6: the cloth

- One thread per token. A proven link turns both threads dark.
- New renderer in `src/lib/zb/cloth.ts`. The same data always gives the same cloth.
- Nothing about the tipster appears in it.
- A downloadable image is enough. No NFT.

---

## Words we use

- Describe transactions, never people. "This wallet sent 455.94 BNB back to the wallet that funded it", not "scammer".
- Never say untraceable or anonymous. Say "harder to link".
- Tell tipsters plainly: **our server can see the tip, the deposit and the refund address.**
- "TAKE" copies the name of a real company, Supertake. Always show the full token address and "fake token using the Supertake name, according to user reports".
- Credit ISACA wherever HeroWorld appears.
- Test coins are labelled as test coins everywhere, including the video.
- No "safe", no "buy", no price predictions, no made-up hashes.
- Never link to a scam token's own website.

## Secrets

Server only, never in git or `NEXT_PUBLIC_*`: `ZB_TREASURY_VIEWING_KEY`, `ZB_BSC_OPERATOR_KEY` (a new testnet-only wallet), `ZB_WATCHER_SECRET`, `ZB_ADMIN_SECRET`, `CG_DEMO_API_KEY`.

The viewing key can't spend, but it shows every deposit. Never send it to an outside website.

---

## Plan

| Dates | Work | Done when |
|---|---|---|
| 23 to 26 Dec | Phase 1 | 3 of 3 payments detected; BNB hashes checked on two nodes |
| By 31 Dec | CoinGecko job, then Phase 2 | Every test in the table passes |
| 1 to 3 Jan | Phase 3 | TAKE and MST both show the right answer |
| 4 to 8 Jan | Phases 4 and 5 | One tip goes from form to payout |
| 9 to 10 Jan | Phase 6 and layout | Same data gives the same cloth |
| 11 to 12 Jan | Fixes, README, 5 people try it | They finish without help |
| 13 Jan | Video and X post | Shows deposit, record and payout |
| **14 Jan** | **Submit** | Confirmation screenshot saved |

**If time runs short, cut in this order:** cloth detail, the Dying status, the admin page (use a script). **Never cut:** the trail checker, the MST test, the real testnet payment, the transaction hashes.

## Not proven yet, so be honest about it

- **Who pays the rewards in real life?** The demo uses a small pool of test ZEC. Pitch launchpads and token communities as payers, but don't claim any have agreed.
- **Code can find simple loops by itself.** Tipsters add most on links between tokens, so lead the demo with the two TAKE tokens.
- **A scammer can switch to a new wallet.** We catch repeat wallets only.

## Owner's jobs

- [ ] Register on HackQuest and read the full track rules
- [ ] Ask the organisers: (1) Long Loom was in CoinGecko's Long Tail hackathon. Can it enter with new ZEC features? (2) Is Zcash testnet plus BSC testnet accepted as proof of the ZEC flow?
- [ ] Install Noir's testnet extension and get TAZ
- [ ] Get test BNB from a faucet, or ask in the BNB Hack Telegram
- [ ] Create a free CoinGecko Demo key before 31 Dec
