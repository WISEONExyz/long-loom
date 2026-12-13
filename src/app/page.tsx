import Link from "next/link";
import { AddressForm } from "@/components/AddressForm";

// One-tap examples. AVA (whale-heavy) and Blip (widely held) show the contrast. Checked live 9 Dec.
// Hints describe ownership, which changes: re-check them before the demo.
const EXAMPLES = [
  { symbol: "AVA", address: "DKu9kykSfbN5LBfFXtNNDPaX35o4Fv6vJ9FKk7pZpump", hint: "A few wallets hold most of it" },
  { symbol: "Blip", address: "2V1VcRwbu9qpdfApnZ8iMwX8dTjZJK8eRy55jR5Upump", hint: "Widely held" },
  { symbol: "QBTC", address: "6XEE4YaxNArfMdh9KMqen9UgpwuMSCydY2mB5o31pump", hint: "A pump.fun token" },
  { symbol: "QI", address: "8TiMkgvsrat9tM2esko8zVTt99LZLpefUM4SnZaziXaQ", hint: "Another Solana token" },
];

export default function Home() {
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-10 py-4 sm:py-10">
      <section className="flex flex-col gap-4">
        <h1 className="font-serif text-3xl leading-tight sm:text-4xl">
          Paste any Solana token. Get a Kente cloth that shows who holds it.
        </h1>
        <p className="text-dim">
          Every strip, colour and thread comes from a number: holders, price, trading, and how much the biggest
          wallets own. An Akan proverb sums it up. Seal today&apos;s reading on Solana as a permanent record.
        </p>
      </section>

      <AddressForm />

      <section className="flex flex-col gap-3">
        <h2 className="text-sm text-dim">Or try one</h2>
        <ul className="grid gap-2 sm:grid-cols-2">
          {EXAMPLES.map((t) => (
            <li key={t.address}>
              <Link
                href={`/oracle/${t.address}`}
                className="flex flex-col rounded-md border border-line bg-panel px-4 py-3 hover:border-gold"
              >
                <span className="font-semibold">{t.symbol}</span>
                <span className="text-sm text-dim">{t.hint}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
