// Connecting to Noir and paying the deposit. Browser only. Works with old and new Noir installed together.
import { disconnectOldNoir, findNoir, zcashClient, type Installed } from "./noirBridge";
import { buildMemo, DEPOSIT_TAZ, isTestnetShielded } from "./tipMemo";

type Account = { shielded: string; accounts: { id: string }[] };
const onTestnet = (r: unknown) => isTestnetShielded((r as Account).shielded ?? "");

export const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));
/** Noir names this method in its error when the site was disconnected or the account changed */
export const lostAccess = (e: unknown) => errorText(e).includes("zcash_requestAccounts");
/** Thrown when the wallet's account is no longer the one that was connected */
export class AccountChanged extends Error { constructor() { super("The wallet account changed. Connect again."); } }

export async function installedNoir(): Promise<Installed> {
  const found = await findNoir();
  if (!found.old && !found.current) throw new Error("Noir isn't in this browser profile. Open this page in the Chrome profile where you added it, then reload.");
  return found;
}

export async function connectNoir(installed: Installed): Promise<{ shielded: string; accountId: string }> {
  let account = await zcashClient(installed, onTestnet).connect();
  if (installed.old && installed.current) {
    // Both kinds are on: drop the old one, then see whether the newer one was approved
    await disconnectOldNoir();
    const newer = await zcashClient(installed, onTestnet).getAccounts();
    if (!newer) throw new Error("That approval was for the old Noir, which can't pay on testnet. Click Connect Noir again and approve it in the newer Noir's window.");
    account = newer;
  }
  const { shielded, accounts } = account;
  if (!isTestnetShielded(shielded)) throw new Error("This wallet isn't on testnet: its address doesn't start with utest1. In Noir, open Developer Settings and switch to Testnet.");
  return { shielded, accountId: (accounts.find((a) => a.addresses?.shielded === shielded) ?? accounts[0])?.id ?? "" };
}

/** Pays the deposit from the connected account. `beforeAsking` runs just before Noir opens its approval window. */
export async function payDeposit(o: { from: string; to: string; code: string; beforeAsking?: (memo: string) => void }): Promise<string> {
  const installed = await installedNoir();
  // 1.x builds predate NU8, so testnet would reject the payment
  if (!installed.current) throw new Error("This old Noir can connect, but testnet no longer accepts its payments. Send from Noir 2.3.0 or newer.");
  if (installed.old) await disconnectOldNoir(); // so only the newer one asks for approval
  const zcash = zcashClient(installed, (r) => typeof r === "string" || (r as Account).shielded === o.from);
  // The account can be switched in the wallet after connecting, so look again
  const now = await zcash.getAccounts();
  if (!now || now.shielded !== o.from) throw new AccountChanged();
  const memo = buildMemo(o.code, now.shielded);
  o.beforeAsking?.(memo);
  return zcash.sendTransaction({ to: o.to, amount: DEPOSIT_TAZ, memo, fundingSource: "shielded" });
}

/** Asks every installed Noir to forget this site. */
export async function disconnectNoir(): Promise<void> {
  await zcashClient(await installedNoir()).disconnect();
}
