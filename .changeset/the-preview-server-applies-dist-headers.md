---
"@santi020k/site-verify": minor
---

The preview server applies `dist/_headers` with Cloudflare's rules and never serves `_headers` or `_redirects`, so Playwright runs under the production Content-Security-Policy. `runRouteContract` reports `consoleErrors` (console errors, uncaught exceptions, and CSP violations), `auditBuiltSite` reports `invalid-headers-file`, and `parseHeadersFile` and `resolveHeaders` are exported.
