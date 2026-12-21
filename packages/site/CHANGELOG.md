# @santi020k/site

The [earlier module histories](https://github.com/santi020k/site/tree/main/docs/history) cover changes through 0.4.0.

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
