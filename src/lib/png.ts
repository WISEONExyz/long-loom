import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import { Resvg } from "@resvg/resvg-js";

// Fonts are bundled in /fonts (DejaVu, free licence) because Vercel's servers have no system fonts:
// without them resvg silently drops all text and the proverb disappears from the card.
// next.config.ts → outputFileTracingIncludes ships this folder with the API routes.
// turbopackIgnore: without it, these dynamic paths make Turbopack trace (and deploy) the whole project.
const FONT_DIR = path.join(/*turbopackIgnore: true*/ process.cwd(), "fonts");
const FONT_FILES = ["DejaVuSans.ttf", "DejaVuSerif.ttf", "DejaVuSerif-Bold.ttf", "DejaVuSerif-Italic.ttf"].map((f) =>
  path.join(/*turbopackIgnore: true*/ FONT_DIR, f),
);
let checked = false;

export function svgToPng(svg: string, width = 600): Uint8Array {
  if (!checked) {
    FONT_FILES.forEach((f) => readFileSync(/*turbopackIgnore: true*/ f)); // fail loudly if fonts weren't deployed
    checked = true;
  }
  return new Resvg(svg, {
    fitTo: { mode: "width", value: width },
    font: { fontFiles: FONT_FILES, loadSystemFonts: false, defaultFontFamily: "DejaVu Sans", serifFamily: "DejaVu Serif", sansSerifFamily: "DejaVu Sans" },
  })
    .render()
    .asPng();
}

export const pngResponse = (png: Uint8Array, cacheSeconds: number) =>
  new Response(Buffer.from(png), {
    headers: { "content-type": "image/png", "cache-control": `public, max-age=${cacheSeconds}, s-maxage=${cacheSeconds}` },
  });

export const siteUrl = () => (process.env.SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
