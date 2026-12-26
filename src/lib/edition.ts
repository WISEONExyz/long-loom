/**
 * Which front end this deploy shows. By default Dead Threads: private tips about BNB Chain tokens, paid in shielded
 * ZEC, with the Solana check at /solana and one wallet window for both chains. NEXT_PUBLIC_EDITION=solana brings back
 * the old Long Loom front end.
 */
export const ZEC_EDITION = process.env.NEXT_PUBLIC_EDITION !== "solana";
export const APP_NAME = ZEC_EDITION ? "Dead Threads" : "Long Loom";
/** Where the Solana check lives in this edition */
export const SOLANA_HOME = ZEC_EDITION ? "/solana" : "/";
