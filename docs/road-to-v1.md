# Site release plan

## Published baseline

[0.5.0](https://github.com/santi020k/site/releases/tag/v0.5.0) combined the Astro, feedback, brand
and verification modules in `@santi020k/site`. Keep the four subpaths and the existing documentation
URLs. [0.6.0](https://github.com/santi020k/site/releases/tag/v0.6.0) added the browser voter provider
and fixed local development routing for feedback.
[0.7.0](https://github.com/santi020k/site/releases/tag/v0.7.0) added per-call feedback deadlines.
Keep the ten-second default and preserve caller cancellation throughout the response body.

## 0.8.0 · Feedback response limits

Limit large replies per client or per request. Keep existing clients unlimited by default. Test
UTF-8 byte counts, compressed responses, inaccurate lengths, HTTP errors and stream cancellation.
A submission may succeed even when the client cannot read its receipt.

Run `pnpm check` and `pnpm run check:consumer`. The latter installs the archive, compiles the
browser client and builds, audits and previews an Astro site before installing the 0.7.0 baseline.
Compare values and types in all four modules, component props, published asset paths, engine
requirements and peer dependencies. Review CSS behavior and icon names separately.

## 1.0.0 · Compatibility

1. Install the candidate in a feedback site and a documentation site with wide tables. Build both, run
   their browser suites, then restore their previous manifests and frozen lockfiles and test again.
2. Check voting with stored and blocked browser storage, cancellation during navigation and recovery
   after a timeout. Confirm submissions omit voter IDs. Exercise the mock locally and verify the
   production preview omits it.
3. Review type-only exports, component props, CSS paths, icon names, audit findings and error codes.
   Check keyboard access, desktop and mobile layout, and both color schemes. Document intentional
   differences before tagging v1.
4. Follow [Releasing](../CONTRIBUTING.md#releasing). Record the source revision, registry integrity,
   npm provenance and upgrade results in the release review. Smoke-test all four imports from npm.
