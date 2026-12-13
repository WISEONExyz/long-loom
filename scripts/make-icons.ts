// Draws the app icons into public/ (run: npm run icons). A small Kente weave on the ink ground.
import { writeFileSync } from "node:fs";
import { Resvg } from "@resvg/resvg-js";

const INK = "#2B1A12", C = ["#FFE46D", "#FFB924", "#F27F01", "#B3261E", "#1D7A3E", "#FFF5E1"];

/** pad = share of the canvas kept clear (maskable icons need a ~20% safe zone). round = rounded corners. */
function icon(pad: number, round: boolean) {
  const S = 512, inner = S * (1 - 2 * pad), x0 = S * pad, n = 6, w = inner / n;
  let cells = "";
  for (let i = 0; i < n; i++) {
    // warp: vertical strips; weft blocks every other row in a step pattern, like a Kente strip
    cells += `<rect x="${x0 + i * w}" y="${x0}" width="${w}" height="${inner}" fill="${C[i % 5]}"/>`;
    for (let j = 0; j < n; j++) if ((i + j) % 2 === 0)
      cells += `<rect x="${x0 + i * w + w * 0.18}" y="${x0 + j * w + w * 0.18}" width="${w * 0.64}" height="${w * 0.64}" fill="${j % 3 === 0 ? INK : C[(i + j + 2) % 6]}"/>`;
  }
  const clip = `<clipPath id="c"><rect x="${x0}" y="${x0}" width="${inner}" height="${inner}" rx="${inner * 0.16}"/></clipPath>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}" viewBox="0 0 ${S} ${S}"><defs>${clip}</defs>` +
    `<rect width="${S}" height="${S}" fill="${INK}" ${round ? `rx="${S * 0.22}"` : ""}/><g clip-path="url(#c)">${cells}</g></svg>`;
}
const png = (svg: string, size: number) => new Resvg(svg, { fitTo: { mode: "width", value: size } }).render().asPng();

const any = icon(0.14, true), maskable = icon(0.22, false), apple = icon(0.14, false);
writeFileSync("public/icon-192.png", png(any, 192));
writeFileSync("public/icon-512.png", png(any, 512));
writeFileSync("public/icon-maskable-512.png", png(maskable, 512));
writeFileSync("public/apple-touch-icon.png", png(apple, 180));
writeFileSync("src/app/icon.svg", any);
console.log("✓ icons written to public/ and src/app/icon.svg");
