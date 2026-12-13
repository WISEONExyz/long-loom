import type { Metadata } from "next";
import { AccountView } from "@/components/AccountView";

export const metadata: Metadata = { title: "Account" };

export default function AccountPage() {
  return (
    <div className="stack" style={{ gap: 24 }}>
      <section className="in">
        <p className="lbl">Account</p>
        <h1 className="disp h1" style={{ marginTop: 8 }}>Your wallet and settings.</h1>
      </section>
      <AccountView />
    </div>
  );
}
