import Link from "next/link";
import { BnbForm } from "@/app/bnb/BnbForm";
import { ClothAndTokens } from "@/app/bnb/ClothAndTokens";
import { InstallCard } from "./Pwa";

const STEPS = [
  { title: "Check it on BNB Chain", body: "Paste a token. We read its pools, its trades and the wallets that launched it, and link every transaction so you can check for yourself." },
  { title: "Prove a link", body: "Know two tokens with the same money behind them? Paste the BNB transactions. We check them first, and that part is free." },
  { title: "Get paid in shielded ZEC", body: "Pay a 0.01 TAZ deposit from Noir. Once your proof is on the record, the deposit comes back with a reward. The Zcash chain hides who paid and how much." },
];

/** Home page of the BNB Chain × Zcash edition. */
export function ZecHome() {
  return (
    <div className="stack" style={{ gap: 28 }}>
      <section className="zhero in">
        <div className="zhero-in">
          <div className="zhero-text">
            <h1 className="disp h1">Follow the money.<br />Prove it privately.</h1>
            <p style={{ marginTop: 16, fontSize: 18, maxWidth: 540 }}>
              Dead Threads follows the money behind BNB Chain tokens. Spot two that are linked, send the proof, and get paid in shielded ZEC.
            </p>
            <p style={{ marginTop: 12, fontSize: 15, fontWeight: 600 }}>Payments use test coins for now.</p>
          </div>
          <div className="card"><BnbForm /></div>
        </div>
        <div className="zends"><span>Public on BNB Chain</span><span className="shield">Shielded on Zcash</span></div>
        <div className="desk"><Weave cols={30} /></div>
        <div className="phone"><Weave cols={14} /></div>
      </section>

      <InstallCard />

      <ol className="grid zsteps" aria-label="How it works">
        {STEPS.map((s, i) => (
          <li key={s.title} className="card c4">
            <span className="num" style={{ color: "var(--step)" }}>{i + 1}</span>
            <h2 className="h3" style={{ marginTop: 8 }}>{s.title}</h2>
            <p className="muted" style={{ marginTop: 6, fontSize: 15 }}>{s.body}</p>
          </li>
        ))}
      </ol>

      <section className="card dark row between">
        <div><h2 className="h3">Know two tokens that are linked?</h2><p className="muted" style={{ marginTop: 6 }}>No name, no email and no BNB wallet. Test coins only.</p></div>
        <Link href="/bnb/tip" prefetch={false} className="btn gold">Send a private tip</Link>
      </section>

      <ClothAndTokens />
    </div>
  );
}

const ROWS = 3, S = 36;

/** A band of cloth: open diamonds on the left (anyone can look in) that close up on the right, with a green core once they are shielded. */
function Weave({ cols: COLS }: { cols: number }) {
  const cells = Array.from({ length: COLS * ROWS }, (_, i) => ({ c: i % COLS, r: Math.floor(i / COLS) }));
  const diamond = (x: number, y: number, k: number) => `M${x} ${y - k}L${x + k} ${y}L${x} ${y + k}L${x - k} ${y}Z`;
  return (
    <svg className="zweave" viewBox={`0 0 ${COLS * S} ${ROWS * S}`} preserveAspectRatio="none" aria-hidden="true">
      <rect width={COLS * S} height={ROWS * S} fill="#130B20" />
      {cells.map(({ c, r }) => {
        const x = (c + 0.5) * S, y = (r + 0.5) * S, closed = c / (COLS - 1);
        const hole = Math.round((1 - closed) * 11 * 10) / 10;
        return (
          <g key={`${c}-${r}`}>
            <path d={diamond(x, y, S / 2)} fill={c % 2 === r % 2 ? "#D1D1DF" : "#9A74D6"} opacity={Math.round((1 - closed * 0.7) * 100) / 100} />
            <path d={diamond(x, y, 13)} fill="#130B20" />
            {hole > 2 ? <path d={diamond(x, y, hole)} fill="#F6F2FF" /> : <path d={diamond(x, y, 4)} fill="#3DDC97" />}
          </g>
        );
      })}
    </svg>
  );
}
