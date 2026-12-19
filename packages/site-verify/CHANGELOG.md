# @santi020k/site-verify

## 0.4.0

### Minor Changes

- The preview server applies `dist/_headers` with Cloudflare's rules and never serves `_headers` or `_redirects`, so Playwright runs under the production Content-Security-Policy. `runRouteContract` reports `consoleErrors` (console errors, uncaught exceptions, and CSP violations), `auditBuiltSite` reports `invalid-headers-file`, and `parseHeadersFile` and `resolveHeaders` are exported. ([e16fa9b](https://github.com/santi020k/site/commit/e16fa9bfca973ea42f39f1598453fe98ec8c4317))

## 0.3.0

### Minor Changes

- `auditBuiltSite` checks more of what a broken deploy looks like: ([9276469](https://github.com/santi020k/site/commit/9276469ef13cd1a174859e700d6f02369d6e0c84))

  - Internal links and their `#fragment` targets must exist in the build (`broken-link`, `broken-fragment`, `invalid-link`), and so must internal images, icons, manifests, and stylesheets (`missing-asset`). External URLs are never fetched.
  - Every `<img>` needs an `alt` attribute (`missing-image-alt`).
  - The sitemap must list every audited indexable route and no `noindex` route (`missing-from-sitemap`, `noindex-in-sitemap`).

  The link and sitemap checks are on by default; turn them off with `checkLinks: false` or `checkSitemapCoverage: false`.

## 0.2.0

### Minor Changes

- `startPreviewServer` answers an extension-free directory path with a 307 to its trailing-slash URL, like Cloudflare `auto-trailing-slash`, keeps the query string, and collapses leading slashes so a crafted path cannot redirect to another host. The metadata audit covers more cases.

### Patch Changes

- Packages now ship their TypeScript sources, so source maps and go-to-definition resolve to real files.

## 0.1.0

### Minor Changes

- Initial release.
