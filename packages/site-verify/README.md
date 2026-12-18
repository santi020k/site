# `@santi020k/site-verify`

Shared static-site verification helpers that replace per-repository `serve-static.mjs`, `website-artifact.mjs`, and
duplicated Playwright accessibility assertions:

- `createStaticPreviewServer(rootDir)`: Safe static HTTP server with clean 404 fallback and path-traversal containment.
- `auditBuiltSite(options)`: Inspects a built `dist/` folder for canonical links, OG tags, `robots.txt`, `sitemap-index.xml`, `apple-touch-icon`, `404.html` `noindex`, single `<h1>`, and safe external `rel="noopener noreferrer"` links.
- `assertPageContracts(input)`: Reusable Playwright + axe-core assertion runner for overflow, light/dark WCAG 2 AA accessibility, canonical links, and heading structure.

## Install

```sh
pnpm add -D @santi020k/site-verify
```
