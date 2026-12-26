"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";

type Noir = {
  /** The connected shielded address (utest1…), or null */
  address: string | null;
  /** Opens Noir's approval window. Throws with a message people can read. */
  connect: () => Promise<void>;
  disconnect: () => Promise<void>;
  /** Drops the address here without asking Noir, for when it has already let go of the page */
  forget: () => void;
};

const Context = createContext<Noir | null>(null);

/** One Noir (Zcash) connection for the whole app. Kept until the page is reloaded. Noir's code loads on first use. */
export function NoirProvider({ children }: { children: React.ReactNode }) {
  const [address, setAddress] = useState<string | null>(null);
  const forget = useCallback(() => setAddress(null), []);
  const connect = useCallback(async () => {
    const { connectNoir, installedNoir } = await import("@/lib/zb/noirPay");
    setAddress((await connectNoir(await installedNoir())).shielded);
  }, []);
  const disconnect = useCallback(async () => {
    setAddress(null);
    await (await import("@/lib/zb/noirPay")).disconnectNoir();
  }, []);
  const value = useMemo(() => ({ address, connect, disconnect, forget }), [address, connect, disconnect, forget]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useNoir(): Noir {
  const noir = useContext(Context);
  if (!noir) throw new Error("useNoir needs a NoirProvider above it");
  return noir;
}
