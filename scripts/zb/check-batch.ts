// Tests for batch and payout rules. Offline. Run: npx tsx scripts/zb/check-batch.ts
import assert from "node:assert/strict";
import { claimedBefore, isZcashTxid, owedZat, shuffle, sortedProof, taz } from "../../src/lib/zb/batch";

let passed = 0;
const test = (name: string, run: () => void) => { run(); passed++; console.log(`✓ ${name}`); };
const at = (t: string) => claimedBefore(new Date(`2026-12-24T${t}Z`))?.toISOString() ?? null;

test("batches only go out in the hour after 00:00 and 12:00 UTC", () => {
  for (const t of ["11:59:59", "13:00:00", "01:00:00", "18:30:00", "23:59:59"]) assert.equal(at(t), null, t);
  for (const t of ["12:00:00", "12:59:59"]) assert.equal(at(t), "2026-12-24T11:00:00.000Z", t);
});
test("a tip waits at least an hour, across midnight too", () => assert.equal(at("00:05:00"), "2026-12-23T23:00:00.000Z"));
test("shuffle keeps every tip, doesn't touch the input, and gives every order equally", () => {
  const list = [1, 2, 3], seen = new Map<string, number>();
  // Every possible pair of picks: below(3) then below(2)
  for (let a = 0; a < 3; a++) for (let b = 0; b < 2; b++) { const picks = [a, b]; const k = shuffle(list, () => picks.shift()!).join(""); seen.set(k, (seen.get(k) ?? 0) + 1); }
  assert.equal(seen.size, 6); assert.deepEqual(list, [1, 2, 3]); assert.deepEqual(shuffle([], () => 0), []);
});
test("proof is lower case, lowest first, no repeats", () => assert.deepEqual(sortedProof(["0xB", "0xa", "0xb"]), ["0xa", "0xb"]));
test("a tip is owed deposit plus reward, only once recorded", () => {
  assert.equal(owedZat({ outcome: "queued", amountZat: 1_000_000, recorded: false }), 0);
  assert.equal(owedZat({ outcome: "queued", amountZat: 1_000_000, recorded: true }), 2_000_000);
});
test("a refund is exactly what was sent, with no reward", () => {
  assert.equal(owedZat({ outcome: "refund", amountZat: 1_234_567, recorded: false }), 1_234_567);
  assert.equal(owedZat({ outcome: "refund", amountZat: 5, recorded: true }), 5);
  assert.equal(owedZat({ outcome: null, amountZat: 1_000_000, recorded: false }), 0);
});
test("amounts print exactly", () => { for (const [z, s] of [[2_000_000, "0.02"], [1, "0.00000001"], [100_000_000, "1"], [1_000_000_000, "10"], [123_456_789, "1.23456789"]] as const) assert.equal(taz(z), s); });
test("Zcash transaction IDs", () => { assert.ok(isZcashTxid("a".repeat(64))); for (const x of ["0x" + "a".repeat(64), "A".repeat(64), "a".repeat(63), 5, null]) assert.ok(!isZcashTxid(x)); });
console.log(`\n${passed} passed`);
