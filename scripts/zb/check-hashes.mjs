// Test 1B: can free public BNB nodes still return every transaction in trails.json,
// and does the chain agree with the file? Read only. Run: node scripts/zb/check-hashes.mjs
// Nodes run in parallel; each node gets one request at a time so we don't trip its rate limit.
import { readFileSync } from 'node:fs';

// Left out after the 23 Dec 2026 run: publicnode (wants a token), drpc and 1rpc (no receipts).
const NODES = [
  'https://bsc-dataseed.bnbchain.org',
  'https://bsc-dataseed1.defibit.io',
  'https://bsc-dataseed1.ninicoin.io',
  'https://bsc-mainnet.public.blastapi.io',
  'https://api.zan.top/bsc-mainnet',
];

const data = JSON.parse(readFileSync(new URL('../../src/lib/zb/fixtures/trails.json', import.meta.url), 'utf8'));
const same = (a, b) => (a ?? '').toLowerCase() === (b ?? '').toLowerCase();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// One row per hash, with what the file claims about it.
const rows = [];
const add = (id, role, hash, want = {}) => rows.push({ id, role, hash, ...want });
for (const c of data.cases) {
  for (const m of c.moneyIn ?? []) {
    const [from, to] =
      m.leg === 'main to middle' ? [c.mainWallet, c.middleWallet]
      : m.leg === 'middle to creator' ? [c.middleWallet, c.creator]
      : [c.mainWallet, c.creator];
    add(c.id, 'moneyIn', m.hash, { from, to, bnb: m.bnb });
  }
  if (c.launch) add(c.id, 'launch', c.launch, { from: c.creator, token: c.token, isLaunch: true });
  if (c.poolAdd) add(c.id, 'poolAdd', c.poolAdd, { from: c.creator });
  if (c.poolExitCandidate) add(c.id, 'poolExitCandidate', c.poolExitCandidate, { from: c.creator });
  if (c.moneyBack) add(c.id, 'moneyBack', c.moneyBack.hash, { from: c.creator, to: c.mainWallet, bnb: c.moneyBack.bnb });
  if (c.drain) add(c.id, 'drain', c.drain, { from: c.attacker });
}
for (const l of data.links) {
  if (l.transfer) add(l.id, 'transfer', l.transfer.hash, { from: l[l.transfer.from], to: l[l.transfer.to], bnb: l.transfer.bnb });
}
for (const d of data.dustTraps) add('dustTrap', 'dust', d.hash, { from: d.from, to: d.to, dust: true });

async function rpc(url, method, params) {
  let last = 'no reply';
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await sleep(700 * attempt);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
        signal: AbortSignal.timeout(6000),
      });
      const body = await res.json();
      if (body.error) { last = body.error.message; continue; }
      return { result: body.result ?? null };
    } catch (e) { last = e.message; }
  }
  return { error: last };
}

async function runNode(url) {
  const out = new Map();
  const deadline = Date.now() + 50_000;
  for (const r of rows) {
    if (out.has(r.hash)) continue;
    if (Date.now() > deadline) { out.set(r.hash, { tx: { error: 'not reached (time limit)' }, rc: { error: 'not reached (time limit)' } }); continue; }
    const tx = await rpc(url, 'eth_getTransactionByHash', [r.hash]);
    const rc = await rpc(url, 'eth_getTransactionReceipt', [r.hash]);
    out.set(r.hash, { tx, rc });
  }
  return out;
}

const results = await Promise.all(NODES.map(runNode));
const cell = (x) => (x.error ? 'E' : x.result ? 'Y' : '-');

console.log('Nodes (each cell is tx+receipt: Y returned, - null, E error)');
NODES.forEach((n, i) => {
  const vals = [...results[i].values()];
  const full = vals.filter((v) => v.tx.result && v.rc.result).length;
  const errs = [...new Set(vals.flatMap((v) => [v.tx.error, v.rc.error]).filter(Boolean))];
  console.log(`  [${i}] ${n}: ${full}/${vals.length} complete${errs.length ? ' | errors: ' + errs.join('; ').slice(0, 200) : ''}`);
});

// Whole-BNB string with all 18 decimals, so no float rounding.
const toBnb = (hex) => { const w = BigInt(hex); return `${w / 10n ** 18n}.${(w % 10n ** 18n).toString().padStart(18, '0')}`; };
// The file gives amounts to a few decimals: accept the chain value rounded or cut to that precision.
function amountOk(hex, stated) {
  const dec = (stated.split('.')[1] ?? '').length;
  const unit = 10n ** BigInt(18 - dec);
  const want = BigInt(stated.replace('.', '')) * unit;
  const got = BigInt(hex);
  return got - want < unit && want - got <= unit / 2n;
}

const blockTimes = new Map();
const agreed = rows.map((r) => {
  const seen = results.map((m) => m.get(r.hash)).filter((v) => v.tx.result && v.rc.result);
  const key = (v) => [v.tx.result.from, v.tx.result.to, v.tx.result.value, v.tx.result.blockNumber, v.rc.result.status].join('|').toLowerCase();
  return { r, seen, conflict: new Set(seen.map(key)).size > 1 };
});
await Promise.all([...new Set(agreed.filter((a) => a.seen[0]).map((a) => a.seen[0].tx.result.blockNumber))].map(async (b, i) => {
  await sleep(40 * i);
  for (const n of NODES.slice(0, 3)) {
    const res = await rpc(n, 'eth_getBlockByNumber', [b, false]);
    if (res.result) { blockTimes.set(b, new Date(Number(res.result.timestamp) * 1000).toISOString().slice(0, 19)); return; }
  }
}));

let bad = 0;
console.log('\nRows');
for (const { r, seen, conflict } of agreed) {
  const grid = results.map((m) => cell(m.get(r.hash).tx) + cell(m.get(r.hash).rc)).join(' ');
  const notes = [];
  if (seen.length < 2) notes.push(`only ${seen.length} node(s) returned it`);
  if (conflict) notes.push('nodes disagree');
  let shown = '';
  if (seen[0]) {
    const tx = seen[0].tx.result, rc = seen[0].rc.result;
    if (rc.status !== '0x1') notes.push(`status ${rc.status}`);
    if (r.from && !same(tx.from, r.from)) notes.push(`sender is ${tx.from}, file says ${r.from}`);
    if (r.to && !same(tx.to, r.to)) notes.push(`receiver is ${tx.to}, file says ${r.to}`);
    if (r.bnb && !amountOk(tx.value, r.bnb)) notes.push(`amount differs, file says ${r.bnb}`);
    if ((r.bnb || r.dust) && tx.input !== '0x') notes.push('not a plain transfer');
    if (r.dust && BigInt(tx.value) >= 10n ** 16n) notes.push('not under 0.01 BNB');
    if (r.token && !same(rc.contractAddress, r.token)) notes.push(`created contract is ${rc.contractAddress}, file says ${r.token}`);
    if (r.isLaunch && !rc.contractAddress) notes.push('receipt has no contractAddress');
    shown = `${blockTimes.get(tx.blockNumber) ?? 'time unknown'} | ${toBnb(tx.value)} BNB | to ${tx.to}` +
      (r.isLaunch ? ` | created ${rc.contractAddress}` : '') + (tx.input !== '0x' ? ` | method ${tx.input.slice(0, 10)} | ${rc.logs.length} logs` : '');
  }
  if (notes.length) bad++;
  console.log(`${notes.length ? 'CHECK' : 'OK   '} ${r.id} ${r.role} ${r.hash}\n      ${grid} | ${shown}${notes.length ? '\n      >> ' + notes.join('; ') : ''}`);
}
console.log(`\n${rows.length} rows, ${rows.length - bad} match, ${bad} to check`);
process.exitCode = bad ? 1 : 0;
