// Run: npx tsx scripts/zb/check-memo.ts
import assert from "node:assert/strict";
import { buildMemo, claimCode, isTestnetShielded, memoBytes, parseMemo } from "../../src/lib/zb/tipMemo";

const addr = "utest1" + "q".repeat(200);
const code = claimCode(Uint8Array.from({ length: 16 }, (_, i) => i * 17));
assert.equal(code.length, 16);
for (let b = 0; b < 256; b++) assert.ok(parseMemo(buildMemo(claimCode(new Uint8Array(16).fill(b)), addr)), `byte ${b}`);
assert.throws(() => claimCode(new Uint8Array(4)));

const memo = buildMemo(code, addr);
assert.deepEqual(parseMemo(memo), { code, refundAddress: addr });
assert.ok(memoBytes(memo) <= 512);

// Real-money, transparent and malformed addresses are all refused
for (const bad of ["u1" + "q".repeat(200), "tmEZhbWHTpdKMw5it8YDspUXSMGQyFwovpU", "zs1" + "q".repeat(75), "utest1", addr.toUpperCase(), ` ${addr}`, addr + "|x", ""]) {
  assert.equal(isTestnetShielded(bad), false, bad);
  assert.throws(() => buildMemo(code, bad));
}
assert.throws(() => buildMemo("short", addr));
assert.throws(() => buildMemo(code, "utest1" + "q".repeat(600)), /512/);
for (const bad of ["", code, `XX1|${code}|${addr}`, `${memo}|extra`, memo.slice(0, 40)]) assert.equal(parseMemo(bad), null);
console.log("memo checks passed");
