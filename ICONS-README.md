# Long Loom icon set

Unzip into the project root; let it replace `src/app/favicon.ico`.

| File | What it is | Picked up by |
|---|---|---|
| `src/app/favicon.ico` | 16/32/48 px tab icon (filled stamp, readable when tiny) | Next.js automatically |
| `src/app/icon.svg` | Same, as a sharp vector for modern browsers | Next.js automatically |
| `src/app/apple-icon.png` | 180 px iPhone home-screen icon | Next.js automatically |
| `src/app/opengraph-image.png` + `.alt.txt` | 1200×630 link preview for the site | Next.js automatically (pages with their own OG image, like `/oracle/[token]`, keep theirs) |
| `src/app/manifest.ts` | Install name, colours, icons, share target | Next.js automatically (skip it if you already have a manifest; copy the `icons` block in) |
| `public/icon-192.png`, `public/icon-512.png`, `public/icon-maskable-512.png` | Install icons used by the manifest | the manifest |
| `public/brand/logo.svg`, `logo-on-dark.svg` | Mark + "Long Loom" wordmark (text already outlined, no font needed) | header, README, slides |
| `public/brand/mark.svg`, `mark-on-dark.svg`, `mark-small.svg` | The mark alone | anywhere |

Header: `<img src="/brand/logo.svg" alt="Long Loom" height="36" />` (on dark backgrounds use `logo-on-dark.svg`).

Mark: a woven L (gold warp over a green weft, with cloth-tile bands) inside the tilted seal ring. Colours: gold #E3A916, red #B3261E, green #1D7A3E, ink #2B1A12, cream #FFF5E1. Wordmark: Bricolage Grotesque ExtraBold (SIL Open Font License), outlined.
