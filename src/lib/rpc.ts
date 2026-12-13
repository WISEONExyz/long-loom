import "server-only";

// Solana mainnet RPC: fills gaps CoinGecko leaves (authorities when CoinGecko says null, Token-2022 extensions).
// SOLANA_MAINNET_RPC_URL may hold a key, so it stays server-side. The public endpoint is a slow fallback.
const RPC = process.env.SOLANA_MAINNET_RPC_URL || "https://api.mainnet-beta.solana.com";
const TOKEN_2022 = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";

export interface MintInfo {
  mintAuthority: string | null;
  freezeAuthority: string | null;
  token2022: boolean;
  permanentDelegate: string | null;
  /** transfer fee in %, null when there is none */
  transferFeePct: number | null;
}

interface ParsedMint {
  value: {
    owner: string;
    data: { parsed?: { type: string; info: { mintAuthority: string | null; freezeAuthority: string | null; extensions?: { extension: string; state: Record<string, unknown> }[] } } };
  } | null;
}

/** null when the RPC is unreachable or the account isn't a token mint. */
export async function getMintInfo(mint: string): Promise<MintInfo | null> {
  try {
    const res = await fetch(RPC, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getAccountInfo", params: [mint, { encoding: "jsonParsed" }] }),
      next: { revalidate: 600 },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const { result } = (await res.json()) as { result?: ParsedMint };
    const v = result?.value;
    const parsed = v?.data.parsed;
    if (!v || parsed?.type !== "mint") return null;
    const ext = parsed.info.extensions ?? [];
    const delegate = ext.find((e) => e.extension === "permanentDelegate")?.state.delegate;
    const fee = ext.find((e) => e.extension === "transferFeeConfig")?.state as
      | { newerTransferFee?: { transferFeeBasisPoints?: number } }
      | undefined;
    const bps = fee?.newerTransferFee?.transferFeeBasisPoints;
    return {
      mintAuthority: parsed.info.mintAuthority,
      freezeAuthority: parsed.info.freezeAuthority,
      token2022: v.owner === TOKEN_2022,
      permanentDelegate: typeof delegate === "string" ? delegate : null,
      transferFeePct: typeof bps === "number" && bps > 0 ? bps / 100 : null,
    };
  } catch {
    return null;
  }
}
