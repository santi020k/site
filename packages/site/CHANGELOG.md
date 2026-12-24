# @santi020k/site

The [earlier module histories](https://github.com/santi020k/site/tree/main/docs/history) cover changes through 0.4.0.

## 1.1.0

### Minor Changes

- Use `@santi020k/lumen-astro` 7 with the document shell. Lumen 6 still works, and the layouts, props and stylesheet stay the same. Update every Lumen package together. Lumen 7 adds about 260 small phone flag files to each build, so exclude `_astro/??.generated.*.js` if you precache all of `_astro`. ([#17](https://github.com/santi020k/site/pull/17))

### Patch Changes

- The back-to-top button in `SiteDocument` now floats in the bottom corner. Before, it sat below the footer and left an empty strip there. If you already position `.ui-back-to-top` in your own stylesheet, your rule still wins unless it is inside a CSS layer. ([#17](https://github.com/santi020k/site/pull/17))

## 1.0.0

### Major Changes

- Stabilize the four Site imports, Astro layouts and shell stylesheet. Use visible ASCII voter IDs. A failing custom voter provider permits anonymous reads and blocks votes locally. Feedback errors suppress echoed tokens. Static checks and previews now agree on file boundaries and the shell honors reduced motion. ([#13](https://github.com/santi020k/site/pull/13))

## 0.8.0

### Minor Changes

- Set `maxResponseBytes` on a feedback client or a single call to cap the response before JSON parsing. Oversized replies, including HTTP errors, reject with `RESPONSE_TOO_LARGE` and preserve the HTTP status. Existing clients keep their current behavior until they set a limit. ([#11](https://github.com/santi020k/site/pull/11))

## 0.7.0

### Minor Changes

- Set `timeoutMs` per feedback request. Timeouts cover slow response bodies and cancellation also works with custom fetchers. Cancelled calls skip voter storage. Invalid receipts report the actual HTTP status. Use zero to disable the timer and a whole number of milliseconds up to 2,147,483,647 to enable it. ([#9](https://github.com/santi020k/site/pull/9))

## 0.6.0

### Minor Changes

- Reuse your existing voter key with `createBrowserVoterToken` from `@santi020k/site/feedback`. Votes stay consistent when storage is blocked. The client rejects mismatched projects and invalid Turnstile settings before enabling a form. ([#7](https://github.com/santi020k/site/pull/7))

  The Astro integration accepts feedback routes without a trailing slash when a local mock or proxy is active. During `astro dev` only, this relaxes `trailingSlash: "always"` for the entire server.

## 0.5.0

### Minor Changes

- Install `@santi020k/site` once and import `/astro`, `/feedback`, `/brand` or `/verify`. Replace the old standalone imports. Install `sharp@0.35.6` when generating PNG icons. The feedback client runs without Astro or Sharp. ([#5](https://github.com/santi020k/site/pull/5))
