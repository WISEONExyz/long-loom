// Noir 1.x and 2.x can both be switched on in one browser. They listen on the same page channel, and only the first
// to load gets window.noirwallet, so the provider on the page may belong to the wrong one. This asks every
// installed Noir and takes the first usable answer, so an old wallet's "not authorized" can't block the other.
import { ZcashAPI, type ZcashProvider } from "@noir-wallet/sdk";

/** `old` = a 1.x build is on. `current` = how many 2.x copies are on (Web Store plus an unpacked one makes 2). */
export type Installed = { old: boolean; current: number };
type Reply = { result: unknown } | { error: string };

const TIMEOUT_MS = 5 * 60_000; // time to read and approve, same as Noir's own
const PROBE_MS = 1_500;

function post(chainId: string, method: string, params: unknown[] | undefined, onReply: (r: Reply) => void, requestId = `dt_${crypto.randomUUID()}`): () => void {
  const listen = (e: MessageEvent) => {
    if (e.source !== window || e.data?.target !== "noir-provider" || e.data.requestId !== requestId) return;
    const { error, result } = e.data;
    onReply(error === undefined ? { result } : { error: typeof error === "string" ? error : String(error?.message ?? "Noir returned an error") });
  };
  window.addEventListener("message", listen);
  window.postMessage({ target: "noir-content-script", type: "NOIR_REQUEST", requestId, chainId, payload: { method, params: params ?? [] } }, window.location.origin);
  return () => window.removeEventListener("message", listen);
}

/** Which Noir versions are listening. A made-up chain name makes each one answer without opening a window. */
export function findNoir(): Promise<Installed> {
  return new Promise((resolve) => {
    const found: Installed = { old: false, current: 0 };
    const stop = post("dt-probe", "zcash_getAccounts", [], (r) => {
      if ("error" in r && r.error === "Unsupported chain") found.old = true; // 1.x wording
      else found.current++;
    });
    setTimeout(() => { stop(); resolve(found); }, PROBE_MS);
  });
}

/**
 * Disconnects this site from a 1.x Noir only, so it turns down later requests without opening a window.
 * 2.x refuses request IDs over 128 characters before reading them; 1.x takes any length.
 */
export function disconnectOldNoir(): Promise<void> {
  return new Promise((resolve, reject) => {
    const finish = (done: () => void) => { clearTimeout(timer); stop(); done(); };
    const timer = setTimeout(() => finish(() => reject(new Error("The old Noir (1.x) didn't let go of this page. Switch it off in chrome://extensions, then reload."))), 30_000); // its background can be slow to wake
    const stop = post("zcash", "zcash_disconnect", [], (r) => { if ("result" in r) finish(resolve); }, `dt_${crypto.randomUUID()}`.padEnd(200, "x"));
  });
}

/** A Zcash client that talks to every installed Noir and keeps the first result that `accept` allows. */
export function zcashClient(installed: Installed, accept: (result: unknown) => boolean = () => true): ZcashAPI {
  const expected = Number(installed.old) + installed.current;
  const provider: ZcashProvider = {
    request: ({ method, params }) => new Promise((resolve, reject) => {
      const replies: Reply[] = [];
      const finish = (done: () => void) => { clearTimeout(timer); stop(); done(); };
      const timer = setTimeout(() => finish(() => reject(new Error("Noir didn't answer within 5 minutes"))), TIMEOUT_MS);
      const stop = post("zcash", method, params, (r) => {
        if ("result" in r && r.result !== null && accept(r.result)) return finish(() => resolve(r.result));
        replies.push(r);
        if (replies.length < expected) return;
        // Nobody gave a usable result: pass on a refused result, then the most telling error, then "not connected"
        const refused = replies.find((x) => "result" in x && x.result !== null) as { result: unknown } | undefined;
        const errors = replies.flatMap((x) => ("error" in x ? [x.error] : []));
        const error = errors.find((x) => !x.includes("zcash_requestAccounts")) ?? errors[0];
        finish(() => (refused ? resolve(refused.result) : error ? reject(new Error(error)) : resolve(null)));
      });
    }),
    on() {},
    async disconnect() {},
  };
  return new ZcashAPI(provider);
}
