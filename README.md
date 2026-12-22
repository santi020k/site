<h1 align="center">
  <a href="https://site.santi020k.com/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/assets/readme/hero-dark.svg">
      <img src="docs/assets/readme/hero-light.svg" alt="Site by santi020k — One Astro shell. Every product site." width="1200">
    </picture>
  </a>
</h1>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-363396?style=flat-square" alt="License: MIT"></a>
  <a href="package.json"><img src="https://img.shields.io/badge/workspace-Monorepo-1b1a4b?style=flat-square" alt="Workspace: Monorepo"></a>
</p>

[`@santi020k/site`](packages/site/README.md) provides a shared Astro shell built on [Lumen UI](https://lumen.santi020k.com) and [OG](https://og.santi020k.com). It handles navigation, bilingual metadata, Observatory feedback, brand exports and Playwright checks. Each site supplies its own artwork, copy, colors and demos.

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

Install the pinned Quality CLI (`4.5.0`) hooks and run the complete verification gate before handoff:

```sh
pnpm hooks:install
pnpm verify
```

## License

MIT. Copyright 2026 [Santiago Molina](https://santi020k.com). See [LICENSE](LICENSE).
