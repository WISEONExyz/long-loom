// End-to-end seal against the running app (npm run dev), the way a wallet does it:
//   npm run test:seal [token]
// Makes a throwaway ed25519 wallet, asks /api/seal/prepare for the message, signs it, submits,
// then reads the asset from devnet and checks the signature from the on-chain attributes alone.
import { createPrivateKey, generateKeyPairSync, sign } from "node:crypto";
import bs58 from "bs58";
import { verifyAsset } from "./verify-seal";

const BASE = process.env.TEST_BASE_URL ?? "http://localhost:3000";
const token = process.argv[2] ?? "8TiMkgvsrat9tM2esko8zVTt99LZLpefUM4SnZaziXaQ";

async function post(path: string, body: unknown) {
  const r = await fetch(BASE + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json();
  if (!r.ok) throw new Error(`${path} ${r.status}: ${j.error}`);
  return j;
}

async function main() {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const sealer = bs58.encode(Buffer.from(publicKey.export({ format: "jwk" }).x!, "base64url"));
  console.log("throwaway wallet", sealer);

  const prep = await post("/api/seal/prepare", { token, sealer, caller: "@longloom_test", callerLink: "https://x.com/longloom_test/status/123?s=20" });
  if (prep.alreadySealed) return console.log("Already sealed today:", prep.alreadySealed.receiptUrl, "— try another token");
  if (prep.inProgress) return console.log("Someone is sealing this token right now");
  console.log(`message to sign:\n---\n${prep.message}\n---`);

  // a wrong signature must be refused
  const bad = await fetch(BASE + "/api/seal/submit", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ claimId: prep.claimId, signature: bs58.encode(new Uint8Array(64)) }) });
  if (bad.status !== 401) throw new Error(`bad signature should be 401, got ${bad.status}`);
  console.log("✓ wrong signature refused (401)");

  const signature = bs58.encode(sign(null, Buffer.from(prep.message, "utf8"), createPrivateKey(privateKey.export({ format: "pem", type: "pkcs8" }))));
  const t = Date.now();
  const res = await post("/api/seal/submit", { claimId: prep.claimId, signature });
  console.log(`submit → ${res.state} in ${((Date.now() - t) / 1000).toFixed(1)}s`, res.receiptUrl ?? "");
  if (res.state !== "sealed") return;

  const again = await fetch(BASE + "/api/seal/submit", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ claimId: prep.claimId, signature }) });
  if (again.status !== 409) throw new Error(`replay should be 409, got ${again.status}`);
  console.log("✓ replayed signature refused (409)");

  const v = await verifyAsset(res.asset);
  if (!v.signed || !v.valid || v.sealer !== sealer || v.owner !== sealer) throw new Error(`on-chain check failed: ${JSON.stringify(v)}`);
  console.log(`✓ on-chain: owner = sealer, signature verifies from the attributes alone (caller ${v.caller}, ${v.callerLink})`);
  console.log(res.explorer);
}

main().catch((e) => { console.error("✕", e.message); process.exit(1); });
