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

| Package                                                        | Responsibility                                                                                                                                                                           |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`@santi020k/site-astro`](packages/site-astro/README.md)       | `santiSite()` Astro integration, Lumen Rolldown chunking, `SiteDocument` and `LegalShell` layouts, the `scrollableTables()` Markdown plugin, and SEO/i18n/`llms.txt` helpers.            |
| [`@santi020k/site-feedback`](packages/site-feedback/README.md) | Typed Observatory feedback API client plus local Vite dev middleware for offline board testing.                                                                                          |
| [`@santi020k/site-verify`](packages/site-verify/README.md)     | Built-HTML auditor for metadata, internal links and fragments, assets, image `alt`, and sitemap coverage; preview server that applies `_headers`; Playwright + axe-core contract helper. |
| [`@santi020k/site-brand`](packages/site-brand/README.md)       | Deterministic `mask-icon.svg`, `maskable-icon.svg`, `apple-touch-icon.png`, and light/dark README hero SVGs.                                                                             |

All four packages share one fixed version number. The repository's own documentation website (`apps/website`,
`site.santi020k.com`) dogfoods all four packages directly, and renders each package README as a guide page at
`site.santi020k.com/packages/<name>/`. Start with the [quickstart](https://site.santi020k.com/quickstart/).

## Install from source

The first npm release is pending. In the Site checkout, build local packages with Node.js 22.23.4 or newer
and pnpm 12.29.0.

```sh
pnpm install --frozen-lockfile
pnpm run pack:local
```

The tarballs land in `dist/<version>/`. Follow the [local install guide](https://site.santi020k.com/quickstart/#install)
to copy them into your Astro site and install them with npm. Install the shell and feedback client together.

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

Install the pinned Quality CLI (`4.5.0`) hooks and run the complete verification gate before handoff:

```sh
pnpm hooks:install
pnpm verify
```

## License

MIT. Copyright 2026 [Santiago Molina](https://santi020k.com). See [LICENSE](LICENSE).
