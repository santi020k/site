# @santi020k/site

The [earlier module histories](https://github.com/santi020k/site/tree/main/docs/history) cover changes through 0.4.0.

## 0.6.0

### Minor Changes

- Reuse your existing voter key with `createBrowserVoterToken` from `@santi020k/site/feedback`. Votes stay consistent when storage is blocked. The client rejects mismatched projects and invalid Turnstile settings before enabling a form. ([#7](https://github.com/santi020k/site/pull/7))

  The Astro integration accepts feedback routes without a trailing slash when a local mock or proxy is active. During `astro dev` only, this relaxes `trailingSlash: "always"` for the entire server.

## 0.5.0

### Minor Changes

- Install `@santi020k/site` once and import `/astro`, `/feedback`, `/brand` or `/verify`. Replace the old standalone imports. Install `sharp@0.35.6` when generating PNG icons. The feedback client runs without Astro or Sharp. ([#5](https://github.com/santi020k/site/pull/5))
