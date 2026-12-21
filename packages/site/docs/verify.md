# `@santi020k/site/verify`

Static-site verification helpers that replace per-repository `serve-static.mjs`, `website-artifact.mjs`, and
duplicated Playwright accessibility assertions.

## Install

```sh
npm install -D @santi020k/site
```

## `auditBuiltSite(options)`

```js
import { auditBuiltSite } from "@santi020k/site/verify";

const result = await auditBuiltSite({
  distDir: "dist",
  requiredRoutes: ["/", "/quickstart/", "/privacy/", "/404.html"],
  siteUrl: "https://site.santi020k.com",
  requireLlmsTxt: true, // default false
  // requireRobotsTxt, requireSitemap, requireAppleTouchIcon,
  // checkLinks, and checkSitemapCoverage default to true
});

if (!result.ok) {
  for (const { code, route, message } of result.findings) {
    console.error(`[${code}] ${route}: ${message}`);
  }
  process.exitCode = 1;
}
```

Routes resolve to `dist/<route>/index.html` or `dist/<route>.html` (Astro's `directory` and `file` build formats).
HTML comments, `<script>`, `<style>`, `<template>`, and `<textarea>` contents are ignored, attribute order and
quoting do not matter, and only `<head>` is used for `<title>` (inline SVG titles are fine).

| Code                                                                                  | Applies to                              | Check                                                                                                                                                                                                                 |
| ------------------------------------------------------------------------------------- | --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `missing-robots-txt`, `missing-sitemap`, `missing-llms-txt`                           | site                                    | `robots.txt`, `sitemap-index.xml`, `llms.txt` exist.                                                                                                                                                                  |
| `invalid-headers-file`                                                                | site                                    | When `_headers` exists, every line is one Cloudflare accepts (pattern, `Name: value`, `! Name`) and the file stays within 100 rules and 2,000-character lines. Cloudflare skips bad lines without failing the deploy. |
| `missing-route-html`, `invalid-route`                                                 | route                                   | The HTML file exists inside `distDir`.                                                                                                                                                                                |
| `missing-lang`                                                                        | every page                              | `<html lang>` is not empty.                                                                                                                                                                                           |
| `missing-title`, `duplicate-title`                                                    | every page                              | Exactly one non-empty `<title>` in `<head>`.                                                                                                                                                                          |
| `missing-description`, `duplicate-description`                                        | every page                              | One non-empty `<meta name="description">`.                                                                                                                                                                            |
| `invalid-h1-count`                                                                    | every page                              | Exactly one `<h1>`.                                                                                                                                                                                                   |
| `duplicate-id`                                                                        | every page                              | Each `id` is unique.                                                                                                                                                                                                  |
| `unsafe-blank-link`                                                                   | every page                              | `target="_blank"` links have `rel="noopener noreferrer"`.                                                                                                                                                             |
| `404-missing-noindex`                                                                 | `/404`, `/404/`, `/404.html`            | The page declares robots `noindex`.                                                                                                                                                                                   |
| `missing-canonical`, `duplicate-canonical`, `invalid-canonical`, `canonical-mismatch` | indexable pages                         | One absolute canonical URL on the `siteUrl` origin whose path matches the route (trailing slash and `.html` ignored; a `siteUrl` base path is kept).                                                                  |
| `missing-og-image`, `invalid-og-image`                                                | indexable pages                         | `og:image` is an absolute http(s) URL.                                                                                                                                                                                |
| `missing-apple-touch-icon`                                                            | indexable pages                         | An `apple-touch-icon` link is present.                                                                                                                                                                                |
| `missing-image-alt`                                                                   | every page                              | Every `<img>` has an `alt` attribute (`alt=""` marks a decorative image). Images with `aria-hidden="true"` or `role="presentation"` are skipped.                                                                      |
| `broken-link`, `invalid-link`                                                         | every page, `checkLinks`                | Internal `<a href>` and `<area href>` targets match a file in `distDir`, the way a static host resolves them: `/dir/` is `dir/index.html`, `/name` is `name/index.html`, `name.html`, or the file `name`.             |
| `broken-fragment`                                                                     | every page, `checkLinks`                | A link's `#fragment` matches an `id` (or `<a name>`) on the target page. `#top` and a bare `#` always pass.                                                                                                           |
| `missing-asset`                                                                       | every page, `checkLinks`                | Internal `<img src>` and `<link>` icons, manifests, stylesheets, and preloads match a file in `distDir`.                                                                                                              |
| `missing-from-sitemap`, `noindex-in-sitemap`                                          | indexable pages, `checkSitemapCoverage` | `sitemap-index.xml` and the sitemaps it lists include every audited indexable route and no route that declares `noindex`.                                                                                             |

The audit and preview resolve file links inside the build directory. Links to outside files and
aliases for `_headers`, `_redirects` or `_routes.json` cannot satisfy a public link check. Keep
the headers file inside the build directory as well.

Pages that declare robots `noindex` skip the indexable-only checks.

Link checks only follow URLs on the `siteUrl` origin and inside its base path; other origins and schemes such as
`mailto:` are never fetched. Each broken target is reported once per page, however often the page links to it, and
findings keep the order of `requiredRoutes`. Set `checkLinks: false` or `checkSitemapCoverage: false` to skip those
checks, for example while a sitemap is generated by a later step.

## `createStaticPreviewServer(rootDir, options?)`

```js
import { createStaticPreviewServer } from "@santi020k/site/verify";

const server = createStaticPreviewServer("dist");
server.listen(4398, "127.0.0.1");
```

Returns a Node `http.Server` for Playwright and local checks that behaves like Cloudflare static assets with
`html_handling: "auto-trailing-slash"` and `not_found_handling: "404-page"`:

- `/` and `/dir/` serve `index.html`; `/dir` serves `dir/index.html`; `/name` serves `name.html`. Missing paths get
  `404.html` with status 404, or a plain-text 404 when there is no `404.html`.
- `GET` and `HEAD` only (other methods get 405). Responses set `Cache-Control: no-store`,
  `X-Content-Type-Options: nosniff`, and a content type for HTML, CSS, JS, JSON, source maps, images, fonts,
  `.webmanifest`, `.xml`, `.txt`, `.wasm`, and media files.
- `rootDir/_headers` applies to pages, assets, and the 404 page with Cloudflare's rules (see
  [`parseHeadersFile`](#_headers-parseheadersfile-and-resolveheaders)), so Playwright runs under your production
  Content-Security-Policy. Its headers replace the defaults above. Pass `{ headersFile: false }` to skip it.
  `_headers`, `_redirects`, and `_routes.json` are never served, and `_redirects` rules are not applied.
- Requests never read outside `rootDir`. That covers raw and encoded `..` (`..%2f`, `%2e%2e`, `..%5c`), absolute
  paths, sibling prefixes like `/dist-evil`, NUL bytes, and symlinks that point outside the root. Malformed
  encoding returns 400.

## `runRouteContract(input)`

```ts
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { runRouteContract } from "@santi020k/site/verify";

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
`{ route, colorScheme, consoleErrors, h1Count, hasHorizontalOverflow, violations }`. It reports results and never
asserts, so your test decides what fails.

`consoleErrors` lists `console.error` messages and uncaught exceptions from loading and analyzing the route: script
errors, failed requests, and Content-Security-Policy violations. Assert it is empty to catch a CSP that blocks your
theme script. Chromium also logs a 404 document as a failed request, so expect one entry on purpose-built 404
routes. It stays empty for a page object without `on` and `off`.

## `_headers`: `parseHeadersFile` and `resolveHeaders`

```ts
import { readFile } from "node:fs/promises";
import { parseHeadersFile, resolveHeaders } from "@santi020k/site/verify";

const file = parseHeadersFile(await readFile("dist/_headers", "utf8"));
file.problems; // [{ line, message }] for lines Cloudflare would skip

resolveHeaders(file, "/quickstart/").get("content-security-policy");
resolveHeaders(file, "/_astro/app.js", { "Cache-Control": "public, max-age=0, must-revalidate" }).get("cache-control");
```

Both follow Cloudflare's documented behavior for
[Workers static assets](https://developers.cloudflare.com/workers/static-assets/headers/):

- A block is a URL pattern line, then `Name: value` lines and `! Name` detach lines; `#` starts a comment. Names are
  case-insensitive, and blocks with the same pattern merge.
- Every matching rule applies, in UTF-8 byte order of the pattern rather than file order. In each rule, detaches run
  before sets. The first rule to set a header replaces the default; later rules append with `, `.
- `*` matches anything (one per pattern) and `:name` matches one path segment. `:splat` and `:name` in a value are
  replaced with what they matched.
- `resolveHeaders` returns a `Headers` object. Rules for a specific host (`https://:version.example.workers.dev/*`)
  are kept by the parser but never match a path.
