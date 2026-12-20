# Site release plan

## Published baseline

[0.5.0](https://github.com/santi020k/site/releases/tag/v0.5.0) combined the Astro, feedback, brand
and verification modules in `@santi020k/site`. Keep the four subpaths and the existing documentation
URLs. [0.6.0](https://github.com/santi020k/site/releases/tag/v0.6.0) added the browser voter provider
and fixed local development routing for feedback.

## 0.7.0 · Feedback deadlines

Keep the client default of ten seconds. Allow a single request to override that limit. Cover a stalled
body, a late response, caller cancellation and a submission accepted without a receipt. A timeout
leaves delivery uncertain, so callers should preserve drafts and avoid automatic resubmission.

Run `pnpm check` and `pnpm run check:consumer`. The consumer check installs the packed package alone
and compiles the browser client. It then builds and audits an Astro site, checks the production preview,
and compares the exported values of all four modules against 0.6.0 using TypeScript. The previous
package is installed only in the temporary consumer after its standalone checks.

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
