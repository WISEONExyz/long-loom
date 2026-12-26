import Link from "next/link";
import { BnbForm } from "@/app/bnb/BnbForm";
import { ClothAndTokens } from "@/app/bnb/ClothAndTokens";
import { InstallCard } from "./Pwa";

const STEPS = [
  { title: "Prove the link", body: "Paste two BNB Chain tokens and the transactions that connect them. We check the proof first, and that part is free." },
  { title: "Pay a shielded deposit", body: "Send 0.01 TAZ from the Noir wallet. Your claim code and refund address travel in the encrypted note, not on BNB Chain." },
  { title: "Get paid in shielded ZEC", body: "Once your proof is on the public record, the deposit comes back with a reward, sent to your shielded address." },
];

/** Home page: private tips, paid in shielded ZEC. */
export function ZecHome() {
  return (
    <div className="stack" style={{ gap: 28 }}>
      <section className="zhero in">
        <div className="zhero-in">
          <div className="zhero-text">
            <h1 className="disp h1">Prove it privately.<br />Get paid in ZEC.</h1>
            <p style={{ marginTop: 16, fontSize: 18, maxWidth: 540 }}>
              Know two BNB Chain tokens with the same money behind them? Send the proof and get paid in shielded ZEC. Zcash hides who paid and how much, so your tip is harder to link to you.
            </p>
            <div className="row" style={{ marginTop: 22, gap: 12 }}>
              <Link href="/bnb/tip" prefetch={false} className="btn gold">Send a private tip</Link>
              <a href="#why-zcash" className="btn line">Why Zcash?</a>
            </div>
            <p style={{ marginTop: 16, fontSize: 15, fontWeight: 600 }}>Payments use test coins for now.</p>
          </div>
          <div className="card stack" style={{ gap: 12 }}>
            <h2 className="h3">Check a token first</h2>
            <BnbForm />
          </div>
        </div>
        <div className="zends"><span>Public on BNB Chain</span><span className="shield">Shielded on Zcash</span></div>
        <div className="desk"><Weave cols={30} /></div>
        <div className="phone"><Weave cols={14} /></div>
      </section>

      <ol className="grid zsteps" aria-label="How it works">
        {STEPS.map((s, i) => (
          <li key={s.title} className="card c4">
            <span className="num" style={{ color: "var(--step)" }}>{i + 1}</span>
            <h2 className="h3" style={{ marginTop: 8 }}>{s.title}</h2>
            <p className="muted" style={{ marginTop: 6, fontSize: 15 }}>{s.body}</p>
          </li>
        ))}
      </ol>

      <section className="stack" id="why-zcash" aria-labelledby="why-title" style={{ scrollMarginTop: 84 }}>
        <h2 id="why-title" className="disp h2">Why Zcash?</h2>
        <p className="muted" style={{ maxWidth: 720 }}>A new BNB wallet needs BNB for fees, and whoever sent that BNB can lead back to you. A shielded Zcash payment doesn&apos;t show who paid, and you never need a BNB wallet.</p>
        <div className="grid">
          <div className="card c6">
            <h3 className="h3">Public on BNB Chain</h3>
            <ul className="zlist">
              <li>The two tokens</li>
              <li>The BNB transactions that link them</li>
              <li>The record that the link is proven</li>
            </ul>
          </div>
          <div className="card dark c6">
            <h3 className="h3">Shielded on Zcash</h3>
            <ul className="zlist shielded">
              <li>Who paid the deposit</li>
              <li>How much moved, both ways</li>
              <li>Your claim code and refund address</li>
            </ul>
          </div>
        </div>
        <p className="hint">Our server can read deposits and their notes with a viewing key. That key can&apos;t spend anything.</p>
      </section>

      <InstallCard />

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
