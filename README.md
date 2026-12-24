<h1 align="center">
  <a href="https://site.santi020k.com/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/assets/readme/hero-dark.svg">
      <img src="docs/assets/readme/hero-light.svg" alt="Site by santi020k — One Astro shell. Every product site." width="1200">
    </picture>
  </a>
</h1>

<p align="center">
  <a href="https://www.npmjs.com/package/@santi020k/site"><img src="https://img.shields.io/npm/v/@santi020k/site?style=flat-square&amp;color=363396" alt="npm version"></a>
  <a href="https://github.com/santi020k/site/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/santi020k/site/ci.yml?branch=main&amp;style=flat-square&amp;label=CI" alt="CI status"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-363396?style=flat-square" alt="License: MIT"></a>
</p>

[`@santi020k/site`](packages/site/README.md) provides a shared Astro 7 shell built on [Lumen UI](https://lumen.santi020k.com) 7 (or 6) and [OG](https://og.santi020k.com) 2. It handles navigation, bilingual metadata, Observatory feedback, brand exports and Playwright checks. Each site supplies its own artwork, copy, colors and demos.

<p align="center">
  <a href="https://site.santi020k.com">Website</a>
  ·
  <a href="https://site.santi020k.com/quickstart/">Quickstart</a>
  ·
  <a href="#packages">Modules</a>
  ·
  <a href="#develop">Development</a>
  ·
  <a href="docs/road-to-v1.md">Compatibility</a>
  ·
  <a href="https://github.com/santi020k/site/releases">Releases</a>
</p>

## Packages

Install [`@santi020k/site`](https://www.npmjs.com/package/@santi020k/site) once and import the modules you need.
The document shell also needs Lumen UI and OG.

```sh
npm install @santi020k/site @santi020k/lumen-astro@7 @santi020k/og@2
```

```js
// astro.config.mjs
import { santiSite } from "@santi020k/site/astro";
import { defineConfig } from "astro/config";

export default defineConfig({ integrations: [santiSite()] });
```

| Import                                                       | Responsibility                                             |
| ------------------------------------------------------------ | ---------------------------------------------------------- |
| [`@santi020k/site/astro`](packages/site/docs/astro.md)       | Astro 7 integration, layouts, metadata and Markdown tables |
| [`@santi020k/site/feedback`](packages/site/docs/feedback.md) | Typed feedback client and offline Vite mock                |
| [`@santi020k/site/verify`](packages/site/docs/verify.md)     | Static audits, preview server and browser tests            |
| [`@santi020k/site/brand`](packages/site/docs/brand.md)       | SVG artwork and icon generation                            |

The [quickstart](https://site.santi020k.com/quickstart/) covers Astro setup and optional peers.

> [!NOTE]
> `@santi020k/site-feedback`, `@santi020k/site-brand` and `@santi020k/site-verify` are deprecated on npm. Install
> `@santi020k/site` and [replace the old imports](packages/site/README.md#moving-from-standalone-packages).

## Install from source

Run `pnpm install --frozen-lockfile` followed by `pnpm run pack:local` in this checkout.
Use `npm install /path/to/site/dist/<version>/santi020k-site.tgz` in the consuming project.

## Develop

Workspace requirements: Node.js 22.23.4 or newer and pnpm 12.30.1.

```sh
pnpm install
pnpm build
pnpm test
```

Run the documentation website locally:

```sh
pnpm dev:website
```

Install the pinned Quality CLI (`4.5.1`) hooks and run the complete verification gate before handoff:

```sh
pnpm hooks:install
pnpm verify
```

## License

MIT. Copyright 2026 [Santiago Molina](https://santi020k.com). See [LICENSE](LICENSE).
