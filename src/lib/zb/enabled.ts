import { ZEC_EDITION } from "../edition";

/** Dead Threads pages are always on, except in the old Solana front end, where a deploy needs NEXT_PUBLIC_ZB_ENABLED=1. */
export const zbEnabled = () => ZEC_EDITION || process.env.NODE_ENV === "development" || process.env.NEXT_PUBLIC_ZB_ENABLED === "1";
