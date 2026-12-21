import seedrandom from "seedrandom";
import type { ClothSpec, Reading, TokenMetrics } from "./types";

type Rng = () => number;
type Colors = [string, string, string];

const f = (n: number) => Math.round(n * 10) / 10;
const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// ---------- weft motifs (the blocks woven across a strip) ----------

function bands(x: number, y: number, w: number, h: number, c: Colors): string {
  const n = 7;
  const bh = h / n;
  let s = "";
  for (let i = 0; i < n; i++) s += `<rect x="${f(x)}" y="${f(y + i * bh)}" width="${f(w)}" height="${f(bh + 0.5)}" fill="${c[i % 3]}"/>`;
  return s;
}

function checks(x: number, y: number, w: number, h: number, c: Colors): string {
  const cols = 6;
  const cw = w / cols;
  const rows = Math.max(2, Math.round(h / cw));
  const ch = h / rows;
  let s = `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="${c[1]}"/>`;
  for (let r = 0; r < rows; r++)
    for (let k = 0; k < cols; k++)
      if ((r + k) % 2 === 0)
        s += `<rect x="${f(x + k * cw)}" y="${f(y + r * ch)}" width="${f(cw + 0.3)}" height="${f(ch + 0.3)}" fill="${c[0]}"/>`;
  return s;
}

function zigzag(x: number, y: number, w: number, h: number, c: Colors): string {
  let s = `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="${c[0]}"/>`;
  const teeth = 4;
  const tw = w / teeth;
  for (const [row, col] of [[0.3, c[1]], [0.7, c[2]]] as const) {
    let pts = `${f(x)},${f(y + h * row)}`;
    for (let i = 0; i < teeth; i++) {
      pts += ` ${f(x + i * tw + tw / 2)},${f(y + h * row - h * 0.18)} ${f(x + (i + 1) * tw)},${f(y + h * row)}`;
    }
    s += `<polyline points="${pts}" fill="none" stroke="${col}" stroke-width="${f(h * 0.1)}" stroke-linejoin="miter"/>`;
  }
  return s;
}

function diamond(x: number, y: number, w: number, h: number, c: Colors): string {
  const cx = x + w / 2;
  const cy = y + h / 2;
  let s = `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="${c[1]}"/>`;
  [1, 0.62, 0.3].forEach((k, i) => {
    const dx = (w / 2) * k;
    const dy = (h / 2) * k;
    s += `<polygon points="${f(cx)},${f(cy - dy)} ${f(cx + dx)},${f(cy)} ${f(cx)},${f(cy + dy)} ${f(cx - dx)},${f(cy)}" fill="${c[[0, 2, 1][i]]}"/>`;
  });
  return s;
}

function ladder(x: number, y: number, w: number, h: number, c: Colors): string {
  let s = `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="${c[0]}"/>`;
  const rail = w * 0.14;
  s += `<rect x="${f(x + w * 0.12)}" y="${f(y)}" width="${f(rail)}" height="${f(h)}" fill="${c[1]}"/>`;
  s += `<rect x="${f(x + w * 0.74)}" y="${f(y)}" width="${f(rail)}" height="${f(h)}" fill="${c[1]}"/>`;
  const rungs = 5;
  for (let i = 0; i < rungs; i++)
    s += `<rect x="${f(x + w * 0.12)}" y="${f(y + ((i + 0.5) * h) / rungs - h * 0.03)}" width="${f(w * 0.76)}" height="${f(h * 0.06)}" fill="${c[2]}"/>`;
  return s;
}

const MOTIFS = [bands, checks, zigzag, diamond, ladder];

// ---------- warp ground (the plain, lengthwise-striped sections) ----------

function warp(x: number, y: number, w: number, h: number, c: Colors): string {
  let s = `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="${c[0]}"/>`;
  // thin lengthwise threads: a narrow pair at each edge and one in the middle
  const t = Math.max(1.5, w * 0.05);
  for (const px of [0.1, 0.18, 0.47, 0.76, 0.84]) {
    s += `<rect x="${f(x + w * px)}" y="${f(y)}" width="${f(t)}" height="${f(h)}" fill="${px === 0.47 ? c[2] : c[1]}"/>`;
  }
  return s;
}

// ---------- the cloth ----------

export function renderCloth(spec: ClothSpec, W = 600, H = 780): string {
  const rng: Rng = seedrandom(spec.seed + ":weave");
  const { primary, secondary, accent } = spec.palette;
  const fringe = 26;
  const top = fringe;
  const bodyH = H - fringe * 2;

  const total = spec.stripWidths.reduce((a, b) => a + b, 0);
  const widths = spec.stripWidths.map((v) => (v / total) * W);

  // each strip gets its own motif order, but all strips share the block rhythm
  const n = spec.blocksPerStrip * 2; // alternate motif / warp sections
  const secH = bodyH / n;

  let body = "";
  let x = 0;
  widths.forEach((w, i) => {
    const dominant = spec.dominantStrip === i;
    const colors: Colors = dominant ? [accent, primary, secondary] : [primary, secondary, accent];
    const warpColors: Colors = dominant ? [accent, secondary, primary] : [secondary, primary, accent];
    for (let k = 0; k < n; k++) {
      const y = top + k * secH;
      // offset by strip parity → the classic Kente checkerboard across the sewn strips
      const isMotif = (k + i) % 2 === 0;
      if (isMotif) {
        const motif = MOTIFS[Math.floor(rng() * MOTIFS.length)];
        body += motif(x, y, w, secH, colors);
      } else {
        body += warp(x, y, w, secH, warpColors);
      }
    }
    // seam where strips are sewn together
    if (i > 0) body += `<rect x="${f(x - 0.75)}" y="${top}" width="1.5" height="${f(bodyH)}" fill="#000" opacity="0.35"/>`;
    x += w;
  });

  if (spec.hiddenHand) {
    const hx = W * (0.15 + rng() * 0.7);
    body += `<rect x="${f(hx - 1)}" y="${top}" width="7" height="${f(bodyH)}" fill="${accent}"/>`;
    body += `<rect x="${f(hx + 0.5)}" y="${top}" width="4" height="${f(bodyH)}" fill="#000"/>`;
  }

  // fringe: even for growing holder base, ragged and gappy when holders are leaving
  let fr = "";
  const threads = Math.round(W / 6);
  for (let j = 0; j < threads; j++) {
    const fx = (j + 0.5) * (W / threads);
    for (const [y0, dir] of [[top, -1], [top + bodyH, 1]] as const) {
      let len = fringe - 4;
      if (spec.edge === "frayed") {
        if (rng() < 0.25) continue;
        len *= 0.35 + rng() * 0.65;
      } else if (spec.edge === "plain") {
        len *= 0.8 + rng() * 0.2;
      }
      const col = j % 4 === 0 ? accent : primary;
      fr += `<line x1="${f(fx)}" y1="${f(y0)}" x2="${f(fx + (spec.edge === "frayed" ? (rng() - 0.5) * 4 : 0))}" y2="${f(y0 + dir * len)}" stroke="${col}" stroke-width="2" stroke-linecap="round"/>`;
    }
  }

  const border =
    spec.edge === "clean"
      ? `<rect x="1.5" y="${top + 1.5}" width="${W - 3}" height="${f(bodyH - 3)}" fill="none" stroke="${accent}" stroke-width="3"/>`
      : "";

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><g>${body}${border}${fr}</g></svg>`;
}

// ---------- the shareable card ----------

export function renderCard(m: TokenMetrics, spec: ClothSpec, reading: Reading): string {
  const W = 600;
  const clothH = 700;
  const capH = 300;
  const H = clothH + capH;
  const cloth = renderCloth(spec, W, clothH)
    .replace(/^<svg[^>]*>/, "")
    .replace(/<\/svg>$/, "");
  const ink = "#F2E9D6";
  const dim = "#B9AE97";
  const sign = m.change24hPct >= 0 ? "+" : "";

  // naive wrap for the "why" line
  const words = reading.why.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const wd of words) {
    if ((cur + " " + wd).trim().length > 52) { lines.push(cur.trim()); cur = wd; }
    else cur += " " + wd;
  }
  if (cur.trim()) lines.push(cur.trim());

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
<rect width="${W}" height="${H}" fill="#151312"/>
${cloth}
<g font-family="'DejaVu Serif', Georgia, serif" fill="${ink}">
  <text x="32" y="${clothH + 50}" font-size="30" font-weight="bold">${esc(m.symbol)}</text>
  <text x="${W - 32}" y="${clothH + 50}" font-size="18" text-anchor="end" fill="${dim}" font-family="'DejaVu Sans', Arial, sans-serif">${sign}${m.change24hPct.toFixed(1)}% · 24h</text>
  <text x="32" y="${clothH + 105}" font-size="28" font-style="italic">${esc(reading.twi)}</text>
  <text x="32" y="${clothH + 140}" font-size="19" fill="${dim}">“${esc(reading.english)}”</text>
</g>
<g font-family="'DejaVu Sans', Arial, sans-serif" font-size="16" fill="${ink}">
  ${lines.map((l, i) => `<text x="32" y="${clothH + 190 + i * 24}">${esc(l)}</text>`).join("")}
  <text x="32" y="${H - 22}" font-size="13" fill="${dim}">Data by Coingecko API</text>
  <text x="${W - 32}" y="${H - 22}" font-size="13" fill="${dim}" text-anchor="end">Long Loom${m.chain === "base" ? " · Base" : ""}</text>
</g>
</svg>`;
}
