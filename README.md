<p align="center">
  <a href="README.md">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/assets/readme/hero-dark.svg">
      <img src="docs/assets/readme/hero-light.svg" alt="Site by santi020k — One Astro shell. Every product site." width="1200" height="360">
    </picture>
  </a>
</p>

<h1 align="center">Site by santi020k</h1>

<p align="center">Shared Astro shell, Observatory feedback kit, static artifact verifier, and brand asset generators for Santiago-owned sites.</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-363396?style=flat-square" alt="License: MIT"></a>
  <a href="package.json"><img src="https://img.shields.io/badge/workspace-Monorepo-1b1a4b?style=flat-square" alt="Workspace: Monorepo"></a>
</p>

Reusable Astro site foundation built on top of [`@santi020k/lumen-astro`](https://lumen.santi020k.com) and
[`@santi020k/og`](https://og.santi020k.com). Instead of copying header/footer chrome, Lumen Rolldown chunking rules,
bilingual `hreflang` helpers, `llms.txt` generators, Observatory feedback proxies, Playwright accessibility suites,
icon scripts, and README hero SVGs across 30+ product and documentation websites, each site configures the shared
shell and keeps only its own brand palette, copy, and product demos.

<p align="center">
  <a href="https://site.santi020k.com">Website</a>
  ·
  <a href="#packages">Packages</a>
  ·
  <a href="#develop">Development</a>
  ·
  <a href="docs/road-to-v1.md">Road to v1</a>
</p>

## Packages

Install [`@santi020k/site`](https://www.npmjs.com/package/@santi020k/site) once and import the modules you need.

```sh
npm install @santi020k/site
```

| Import                                                       | Responsibility                                             |
| ------------------------------------------------------------ | ---------------------------------------------------------- |
| [`@santi020k/site/astro`](packages/site/docs/astro.md)       | Astro 7 integration, layouts, metadata and Markdown tables |
| [`@santi020k/site/feedback`](packages/site/docs/feedback.md) | Typed feedback client and offline Vite mock                |
| [`@santi020k/site/verify`](packages/site/docs/verify.md)     | Static audits, preview server and browser tests            |
| [`@santi020k/site/brand`](packages/site/docs/brand.md)       | SVG artwork and icon generation                            |

The [quickstart](https://site.santi020k.com/quickstart/) covers Astro setup and optional peers.
See the [migration guide](packages/site/README.md#moving-from-standalone-packages) for the earlier standalone names.

## Install from source

Run `pnpm install --frozen-lockfile` followed by `pnpm run pack:local` in this checkout.
Use `npm install /path/to/site/dist/<version>/santi020k-site.tgz` in the consuming project.

## Develop

Workspace requirements: Node.js 22.23.4 or newer and pnpm 12.29.0.

```sh
pnpm install
pnpm build
pnpm test
```

Run the documentation website locally:

```sh
pnpm dev:website
```

Install the pinned Quality CLI (`4.1.0`) hooks and run the complete verification gate before handoff:

```sh
pnpm hooks:install
pnpm verify
```

## License

MIT. Copyright 2026 [Santiago Molina](https://santi020k.com). See [LICENSE](LICENSE).
