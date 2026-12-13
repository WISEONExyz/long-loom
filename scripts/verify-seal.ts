// Anyone can check a Long Loom receipt from the chain alone:
//   npm run verify:seal <asset address>
// Reads the asset's on-chain attributes, rebuilds the exact "Long Loom seal" message and checks the
// sealer's ed25519 signature. Needs only a Solana RPC (SOLANA_RPC_URL, default devnet); no keys.
import { fetchAsset, mplCore } from "@metaplex-foundation/mpl-core";
import { publicKey } from "@metaplex-foundation/umi";
import { createUmi } from "@metaplex-foundation/umi-bundle-defaults";
import { verifySealAttributes } from "../src/lib/sealMessage";

export async function verifyAsset(asset: string) {
  const umi = createUmi(process.env.SOLANA_RPC_URL ?? "https://api.devnet.solana.com").use(mplCore());
  const a = await fetchAsset(umi, publicKey(asset));
  const attrs = a.attributes?.attributeList ?? [];
  return { owner: a.owner.toString(), ...verifySealAttributes(attrs) };
}

const asset = process.argv[2];
if (asset && process.argv[1]?.includes("verify-seal")) {
  verifyAsset(asset).then((r) => {
    if (!r.signed) return console.log("This receipt was sealed before wallet signatures (no sealer on-chain).");
    console.log(`Message rebuilt from the chain:\n---\n${r.message}\n---`);
    console.log(r.valid ? `✓ Signed by ${r.sealer} (owner ${r.owner})` : "✕ Signature does NOT match");
    process.exitCode = r.valid ? 0 : 1;
  }).catch((e) => { console.error(e.message); process.exitCode = 1; });
}
