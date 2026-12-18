# `@santi020k/site-astro`

Shared Astro integration, metadata/i18n/`llms.txt` helpers, and reusable document/legal shells built on
`@santi020k/lumen-astro` and `@santi020k/og`:

- `santiSite(options)`: Astro integration that wires Lumen Rolldown phone-control chunk splitting and optional Observatory feedback dev middleware/proxy.
- `resolveManifestOgImage`, `buildLocaleAlternates`, `renderLlmsTxt`, `renderRobotsTxt`: Deterministic metadata and SEO helpers.
- `@santi020k/site-astro/components/SiteDocument.astro` & `LegalShell.astro`: Reusable accessible document and legal-page shells.

## Install

```sh
pnpm add @santi020k/site-astro @santi020k/lumen-astro @santi020k/og astro
```
