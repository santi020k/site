# `@santi020k/site-brand`

Deterministic brand asset derivation for product websites and GitHub READMEs:

- `deriveIconAssets(faviconSvg)`: Validates the named `<rect id="tile" .../>` contract and produces `mask-icon.svg` and `maskable-icon.svg`.
- `writeIconSet({ faviconPath, outputDir })`: Writes `mask-icon.svg`, `maskable-icon.svg`, and a 180×180 `apple-touch-icon.png` via `sharp`.
- `renderReadmeHeroSvg(options)`: Generates 1200×360 light and dark README hero SVGs in the shared studio house style.

## Install

```sh
pnpm add -D @santi020k/site-brand
```
