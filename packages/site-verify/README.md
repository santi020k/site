# `@santi020k/site-verify`

Static-site verification helpers that replace per-repository `serve-static.mjs`, `website-artifact.mjs`, and
duplicated Playwright accessibility assertions.

## Install

```sh
pnpm add -D @santi020k/site-verify
```

## `auditBuiltSite(options)`

```js
import { auditBuiltSite } from "@santi020k/site-verify";

const result = await auditBuiltSite({
  distDir: "dist",
  requiredRoutes: ["/", "/quickstart/", "/privacy/", "/404.html"],
  siteUrl: "https://site.santi020k.com",
  requireLlmsTxt: true, // default false
  // requireRobotsTxt, requireSitemap, requireAppleTouchIcon default to true
});

if (!result.ok) {
  for (const { code, route, message } of result.findings) console.error(`[${code}] ${route}: ${message}`);
  process.exitCode = 1;
}
```

Routes resolve to `dist/<route>/index.html` or `dist/<route>.html` (Astro's `directory` and `file` build formats).
HTML comments, `<script>`, `<style>`, `<template>`, and `<textarea>` contents are ignored, attribute order and
quoting do not matter, and only `<head>` is used for `<title>` (inline SVG titles are fine).

| Code                                                                                  | Applies to                   | Check                                                                                                                                                |
| ------------------------------------------------------------------------------------- | ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `missing-robots-txt`, `missing-sitemap`, `missing-llms-txt`                           | site                         | `robots.txt`, `sitemap-index.xml`, `llms.txt` exist.                                                                                                 |
| `missing-route-html`, `invalid-route`                                                 | route                        | The HTML file exists inside `distDir`.                                                                                                               |
| `missing-lang`                                                                        | every page                   | `<html lang>` is not empty.                                                                                                                          |
| `missing-title`, `duplicate-title`                                                    | every page                   | Exactly one non-empty `<title>` in `<head>`.                                                                                                         |
| `missing-description`, `duplicate-description`                                        | every page                   | One non-empty `<meta name="description">`.                                                                                                           |
| `invalid-h1-count`                                                                    | every page                   | Exactly one `<h1>`.                                                                                                                                  |
| `duplicate-id`                                                                        | every page                   | Each `id` is unique.                                                                                                                                 |
| `unsafe-blank-link`                                                                   | every page                   | `target="_blank"` links have `rel="noopener noreferrer"`.                                                                                            |
| `404-missing-noindex`                                                                 | `/404`, `/404/`, `/404.html` | The page declares robots `noindex`.                                                                                                                  |
| `missing-canonical`, `duplicate-canonical`, `invalid-canonical`, `canonical-mismatch` | indexable pages              | One absolute canonical URL on the `siteUrl` origin whose path matches the route (trailing slash and `.html` ignored; a `siteUrl` base path is kept). |
| `missing-og-image`, `invalid-og-image`                                                | indexable pages              | `og:image` is an absolute http(s) URL.                                                                                                               |
| `missing-apple-touch-icon`                                                            | indexable pages              | An `apple-touch-icon` link is present.                                                                                                               |

Pages that declare robots `noindex` skip the indexable-only checks.

## `createStaticPreviewServer(rootDir)`

```js
import { createStaticPreviewServer } from "@santi020k/site-verify";

const server = createStaticPreviewServer("dist");
server.listen(4398, "127.0.0.1");
```

Returns a Node `http.Server` for Playwright and local checks:

- `/` and `/dir/` serve `index.html`; `/dir` serves `dir/index.html`; `/name` serves `name.html`. Missing paths get
  `404.html` with status 404, or a plain-text 404 when there is no `404.html`.
- `GET` and `HEAD` only (other methods get 405). Responses set `Cache-Control: no-store`,
  `X-Content-Type-Options: nosniff`, and a content type for HTML, CSS, JS, JSON, source maps, images, fonts,
  `.webmanifest`, `.xml`, `.txt`, `.wasm`, and media files.
- Requests never read outside `rootDir`. That covers raw and encoded `..` (`..%2f`, `%2e%2e`, `..%5c`), absolute
  paths, sibling prefixes like `/dist-evil`, NUL bytes, and symlinks that point outside the root. Malformed
  encoding returns 400.

## `runRouteContract(input)`

```ts
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { runRouteContract } from "@santi020k/site-verify";

test("routes meet the layout and accessibility contract", async ({ page }) => {
  for (const colorScheme of ["light", "dark"] as const) {
    const report = await runRouteContract({
      analyzeAccessibility: async () => (await new AxeBuilder({ page }).analyze()).violations,
      colorScheme,
      page,
      route: "/",
    });
    expect(report.hasHorizontalOverflow).toBe(false);
    expect(report.h1Count).toBe(1);
    expect(report.violations).toEqual([]);
  }
});
```

It emulates the color scheme with reduced motion, opens `route` (relative to Playwright's `baseURL`), and returns
`{ route, colorScheme, h1Count, hasHorizontalOverflow, violations }`. It reports results and never asserts, so your
test decides what fails.
