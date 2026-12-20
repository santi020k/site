# `@santi020k/site-brand`

Deterministic brand asset derivation for product websites and GitHub READMEs.

## Install

[Build the local packages](https://site.santi020k.com/quickstart/#install) and install `@santi020k/site-brand` as a development dependency.

`writeIconSet` renders the PNG with [`sharp`](https://sharp.pixelplumbing.com/), a dependency that ships prebuilt
native binaries for macOS, Linux, and Windows through optional dependencies. Make sure your install keeps optional
dependencies. `sharp` loads only when `writeIconSet` runs, so `deriveIconAssets` and `renderReadmeHeroSvg` work
without it.

## Favicon contract

The source `favicon.svg` needs a numeric `viewBox` and a full-size background tile with `id="tile"` as its first
attribute and a six-digit hex fill:

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 56 56">
  <rect id="tile" width="56" height="56" rx="14" fill="#1b1a4b"/>
  <path fill="#f5f5fa" d="M10 14H46V19H10Z"/>
</svg>
```

## `writeIconSet({ faviconPath, outputDir, appleTouchSize? })`

```js
// scripts/generate-icons.mjs
import { fileURLToPath } from "node:url";
import { writeIconSet } from "@santi020k/site-brand";

await writeIconSet({
  faviconPath: fileURLToPath(new URL("../public/favicon.svg", import.meta.url)),
  outputDir: fileURLToPath(new URL("../public", import.meta.url)),
});
```

Creates `outputDir` if needed and writes:

- `mask-icon.svg`: the tile removed and every hex fill set to `#000000`, for Safari pinned tabs.
- `maskable-icon.svg`: the tile extended to the edges, with the `viewBox` padded by 1/14 of its size per side
  (`0 0 56 56` becomes `-4 -4 64 64`), so the symbol stays in the maskable safe zone.
- `apple-touch-icon.png`: the maskable icon at `appleTouchSize` (default 180, integer 16-1024). The full-bleed tile
  keeps it opaque, so iOS never shows transparent corners as black.

Returns `{ appleTouchIconPath, maskIconPath, maskableIconPath }`.

## `deriveIconAssets(faviconSvg)`

Pure string transform that returns `{ maskIconSvg, maskableIconSvg, tileColor }` without touching the file system.
Throws when the favicon has no `id="tile"` rect or numeric `viewBox`.

## `renderReadmeHeroSvg(options)`

```js
import { writeFile } from "node:fs/promises";
import { renderReadmeHeroSvg } from "@santi020k/site-brand";

const svg = renderReadmeHeroSvg({
  accentHex: "#b86c08",
  brandHex: "#363396",
  eyebrow: "ASTRO & LUMEN",
  headlineLine1: "One Astro shell.",
  headlineLine2: "Every product site.",
  inkHex: "#161533",
  markAccentPath: "M26 39H46V45H26Z",
  markPrimaryPath: "M10 11H46V19H10Z",
  mode: "light", // render once per mode for <picture> light/dark sources
  name: "Site",
  repoPath: "santi020k / site",
  surfaceHex: "#f5f5fa",
});
await writeFile(".github/assets/readme-hero-light.svg", svg);
```

Returns an accessible 1200×360 SVG (`role="img"` with title and description) in the shared studio house style. Every
interpolated value is XML-escaped, including colors and path data.
