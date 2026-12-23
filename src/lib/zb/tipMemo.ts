// The deposit memo and the checks around it. Pure: no wallet, no network.

export const DEPOSIT_TAZ = "0.01";
export const MEMO_MAX_BYTES = 512;

const PREFIX = "DT1"; // Dead Threads memo, version 1
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"; // 32 symbols, none easily confused
const CODE = /^[0-9A-HJKMNP-TV-Z]{16}$/;
// Shape only (testnet prefix + bech32m letters). The wallet checks the checksum.
const TESTNET_UNIFIED = /^utest1[02-9ac-hj-np-z]{50,}$/;

export const isTestnetShielded = (address: string) => TESTNET_UNIFIED.test(address);

/** 16 random bytes in, a 16-character claim code (80 bits) out. */
export function claimCode(bytes: Uint8Array): string {
  if (bytes.length !== 16) throw new Error("claimCode needs 16 bytes");
  return Array.from(bytes, (b) => ALPHABET[b & 31]).join("");
}

export function buildMemo(code: string, refundAddress: string): string {
  if (!CODE.test(code)) throw new Error("Bad claim code");
  if (!isTestnetShielded(refundAddress)) throw new Error("The refund address must be a testnet shielded address (utest1)");
  const memo = `${PREFIX}|${code}|${refundAddress}`;
  if (memoBytes(memo) > MEMO_MAX_BYTES) throw new Error("The memo is over 512 bytes");
  return memo;
}

export function parseMemo(memo: string): { code: string; refundAddress: string } | null {
  const parts = memo.split("|");
  if (parts.length !== 3) return null;
  const [prefix, code, refundAddress] = parts;
  return prefix === PREFIX && CODE.test(code) && isTestnetShielded(refundAddress) ? { code, refundAddress } : null;
}

export const memoBytes = (memo: string) => new TextEncoder().encode(memo).length;
