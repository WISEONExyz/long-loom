/**
 * Which front end this deploy shows. NEXT_PUBLIC_EDITION=zec: the BNB Chain × Zcash look, with Dead Threads as the
 * home page, the Solana check at /solana, and one wallet window for both chains. Unset: Long Loom on Solana, as before.
 */
export const ZEC_EDITION = process.env.NEXT_PUBLIC_EDITION === "zec";
/** Where the Solana check lives in this edition */
export const SOLANA_HOME = ZEC_EDITION ? "/solana" : "/";
