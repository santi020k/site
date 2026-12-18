---
"@santi020k/site-verify": minor
---

`auditBuiltSite` checks more of what a broken deploy looks like:

- Internal links and their `#fragment` targets must exist in the build (`broken-link`, `broken-fragment`, `invalid-link`), and so must internal images, icons, manifests, and stylesheets (`missing-asset`). External URLs are never fetched.
- Every `<img>` needs an `alt` attribute (`missing-image-alt`).
- The sitemap must list every audited indexable route and no `noindex` route (`missing-from-sitemap`, `noindex-in-sitemap`).

The link and sitemap checks are on by default; turn them off with `checkLinks: false` or `checkSitemapCoverage: false`.
