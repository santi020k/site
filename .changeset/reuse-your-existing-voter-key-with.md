---
"@santi020k/site": minor
---

Reuse your existing voter key with `createBrowserVoterToken` from `@santi020k/site/feedback`. Votes stay consistent when storage is blocked. The client rejects mismatched projects and invalid Turnstile settings before enabling a form.

The Astro integration accepts feedback routes without a trailing slash when a local mock or proxy is active. During `astro dev` only, this relaxes `trailingSlash: "always"` for the entire server.
