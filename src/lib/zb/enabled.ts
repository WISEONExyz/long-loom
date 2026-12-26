/** Dead Threads pages are always there in local dev; a deploy needs NEXT_PUBLIC_ZB_ENABLED=1, or NEXT_PUBLIC_EDITION=zec. */
export const zbEnabled = () => process.env.NODE_ENV === "development" || process.env.NEXT_PUBLIC_ZB_ENABLED === "1" || process.env.NEXT_PUBLIC_EDITION === "zec";
