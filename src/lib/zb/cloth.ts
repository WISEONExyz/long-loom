// The Dead Threads cloth: one thread per token. A link on the public record turns both of its threads dark.
// Pure, and the same data always gives the same image. It takes token addresses and links only: nothing about
// tipsters, deposits or times can get in.

export type ClothData = { tokens: readonly string[]; links: readonly (readonly [string, string])[]; credits?: readonly string[] };
export type Weave = { tokens: string[]; links: [string, string][]; dark: Set<string> };

type Colours = [string, string, string];

const ADDRESS = /^0x[0-9a-f]{40}$/;
/** A dark thread keeps its pattern, but only just. */
export type Palette = { bright: readonly [string, string, string, string]; dark: Colours; pale: string; ground: string; ink: string; muted: string; knot: string };
// Kente gold, green, blue, orange
export const KENTE: Palette = { bright: ["#E3A916", "#1D7A3E", "#1E4A93", "#F27F01"], dark: ["#1B100B", "#2B1A12", "#3D281E"], pale: "#F2E9D6", ground: "#FFF5E1", ink: "#2B1A12", muted: "#5E3023", knot: "#B3261E" };
// The BNB Chain × Zcash edition: Iris Violet and Lavender Mist. A proven link stays red: green means a check passed
export const IRIS: Palette = { bright: ["#4B2F80", "#7848C0", "#A9A6C4", "#9A74D6"], dark: ["#130B20", "#201633", "#34264F"], pale: "#E6E3F1", ground: "#F6F2FF", ink: "#201633", muted: "#4B4260", knot: "#B3261E" };

export const CLOTH_W = 1200;
const PAD = 60, TOP = 150, CLOTH_H = 620, BLOCKS = 10, LISTED = 12, LINE = 30;

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const f = (n: number) => String(Math.round(n * 10) / 10);
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** Puts the data in one fixed order, so the order it arrives in never shows. */
export function weaveOf(data: ClothData): Weave {
  const lower = (a: string) => { const x = a.toLowerCase(); if (!ADDRESS.test(x)) throw new Error("Not a BNB Chain address"); return x; };
  const pairs = new Map<string, [string, string]>();
  for (const [x, y] of data.links) {
    const [a, b] = [lower(x), lower(y)].sort();
    if (a === b) throw new Error("A link needs two different tokens");
    pairs.set(`${a}:${b}`, [a, b]);
  }
  const links = [...pairs.keys()].sort().map((k) => pairs.get(k)!);
  const dark = new Set(links.flat());
  return { tokens: [...new Set([...data.tokens.map(lower), ...dark])].sort(), links, dark };
}

const box = (x: number, y: number, w: number, h: number, fill: string) => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="${fill}"/>`;

// The woven blocks. Each fills its box with the first colour, then draws in the other two.
const PATTERNS: ((x: number, y: number, w: number, h: number, c: Colours) => string)[] = [
  // bars
  (x, y, w, h, c) => [0, 1, 2, 3, 4, 5].map((i) => box(x, y + (i * h) / 6, w, h / 6 + 0.4, c[i % 3])).join(""),
  // diamond
  (x, y, w, h, c) => box(x, y, w, h, c[0]) + [0.94, 0.6, 0.28].map((k, i) =>
    `<polygon points="${f(x + w / 2)},${f(y + (h / 2) * (1 - k))} ${f(x + (w / 2) * (1 + k))},${f(y + h / 2)} ${f(x + w / 2)},${f(y + (h / 2) * (1 + k))} ${f(x + (w / 2) * (1 - k))},${f(y + h / 2)}" fill="${[c[1], c[2], c[0]][i]}"/>`).join(""),
  // checks
  (x, y, w, h, c) => box(x, y, w, h, c[0]) + Array.from({ length: 24 }, (_, i) => ({ r: Math.floor(i / 6), k: i % 6 })).filter(({ r, k }) => (r + k) % 2 === 0)
    .map(({ r, k }) => box(x + (k * w) / 6, y + (r * h) / 4, w / 6, h / 4, r % 2 ? c[2] : c[1])).join(""),
  // steps
  (x, y, w, h, c) => box(x, y, w, h, c[0]) + [0, 1, 2].map((i) => box(x + (i * w) / 6, y + (i * h) / 6, w - (i * w) / 3, h / 6 + 0.4, c[1]) + box(x + (i * w) / 6, y + h - ((i + 1) * h) / 6, w - (i * w) / 3, h / 6 + 0.4, c[2])).join(""),
];

/** One token's strip. Colours and patterns come from its address, so it looks the same as the cloth grows. */
function strip(token: string, x: number, w: number, dark: boolean, p: Palette): string {
  const digit = (i: number) => parseInt(token[41 - i], 16), first = digit(0) % 4, second = (first + 1 + (digit(1) % 3)) % 4;
  const c: Colours = dark ? p.dark : [p.bright[first], p.pale, p.bright[second]], h = CLOTH_H / BLOCKS;
  const swap = (digit(2) >> 1) % 2 === 0, one = digit(3) % 4, two = (one + 1 + (digit(4) % 3)) % 4;
  let s = box(x, TOP, w, CLOTH_H, c[0]);
  for (let i = 0; i < BLOCKS; i++) {
    const y = TOP + i * h;
    if ((i % 2 === 0) === swap) s += PATTERNS[i % 4 < 2 ? one : two](x, y, w, h, c);
    // plain ground between blocks, with the lengthwise threads showing
    else for (const [at, colour] of [[0.1, c[1]], [0.2, c[2]], [0.47, c[1]], [0.74, c[2]], [0.84, c[1]]] as const) s += box(x + w * at, y, w * 0.06, h, colour);
  }
  // fringe
  const ends = Math.max(1, Math.round(w / 9));
  for (let i = 0; i < ends; i++) for (const y of [TOP - 22, TOP + CLOTH_H]) s += box(x + ((i + 0.5) * w) / ends - 1.2, y, 2.4, 22, c[i % 3 === 1 && !dark ? 2 : 0]);
  return s;
}

export function renderCloth(data: ClothData, p: Palette = KENTE): string {
  const { tokens, links, dark } = weaveOf(data);
  const W = CLOTH_W, inner = W - PAD * 2, n = tokens.length;
  const step = inner / Math.max(n, 1), width = Math.min(step * 0.94, 210);
  const at = new Map(tokens.map((t, i) => [t, PAD + step * (i + 0.5)]));
  const listed = tokens.slice(0, LISTED), credits = data.credits ?? [];
  const listTop = TOP + CLOTH_H + 100;
  const foot = listTop + listed.length * LINE + (n > LISTED ? LINE : 0) + 24;
  const H = foot + (2 + credits.length) * 26 + 24;

  let s = `<rect width="${W}" height="${f(H)}" fill="${p.ground}"/>`;
  tokens.forEach((t) => { s += strip(t, at.get(t)! - width / 2, width, dark.has(t), p); });

  // One red weft per link, knotted on both threads, so a link shows without relying on colour alone
  const room = CLOTH_H / (links.length + 1), size = Math.min(20, width / 2, room / 2);
  links.forEach(([a, b], i) => {
    const y = TOP + room * (i + 1), [x1, x2] = [at.get(a)!, at.get(b)!];
    s += `<rect x="${f(x1)}" y="${f(y - size / 5)}" width="${f(x2 - x1)}" height="${f(size / 2.5)}" fill="${p.knot}"/>`;
    for (const x of [x1, x2]) s += `<polygon points="${f(x)},${f(y - size)} ${f(x + size)},${f(y)} ${f(x)},${f(y + size)} ${f(x - size)},${f(y)}" fill="${p.knot}" stroke="${p.ground}" stroke-width="${f(size / 6)}"/>`;
  });

  const text = (x: number, y: number, size: number, body: string, extra = "") => `<text x="${f(x)}" y="${f(y)}" font-size="${size}" fill="${p.ink}" ${extra}>${esc(body)}</text>`;
  s += text(PAD, 66, 40, "Dead Threads", `font-family="'DejaVu Serif', Georgia, serif" font-weight="bold"`);
  s += text(PAD, 100, 20, `${count(n, "token")}, ${count(links.length, "proven link")}. A dark thread has a proven link.`);
  if (n <= 40) tokens.forEach((t, i) => { s += text(at.get(t)!, TOP + CLOTH_H + 58, n <= 20 ? 20 : 13, String(i + 1), `text-anchor="middle"`); });
  const number = new Map(tokens.map((t, i) => [t, i + 1]));
  listed.forEach((t, i) => {
    const others = links.filter((l) => l.includes(t)).map(([a, b]) => number.get(a === t ? b : a)!).sort((a, b) => a - b);
    const shown = others.length > 6 ? `${others.slice(0, 6).join(", ")} and ${others.length - 6} more` : others.join(", ");
    s += text(PAD, listTop + i * LINE, 18, `${i + 1}.  ${t}${others.length ? `   linked to ${shown}` : ""}`);
  });
  if (n > LISTED) s += text(PAD, listTop + LISTED * LINE, 18, `and ${n - LISTED} more`);
  [...credits, "No proven link is not the same as safe.", "Token data from BNB Chain. New links are recorded on BSC testnet."].forEach((line, i) => {
    s += `<text x="${PAD}" y="${f(foot + i * 26)}" font-size="16" fill="${p.muted}">${esc(line)}</text>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${f(H)}" width="${W}" height="${f(H)}" font-family="'DejaVu Sans', Arial, sans-serif">${s}</svg>`;
}
