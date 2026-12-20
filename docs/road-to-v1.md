# Site release plan

## 0.5.0 · One Site package

The first publication of the standalone feedback, brand and verification packages used 0.4.0.
The Astro integration ships with them in `@santi020k/site`. Keep the established guide URLs so links from
existing websites continue to work.

1. Run `pnpm check`, `pnpm run check:consumer`, `quality release check` and `quality release publish --dry-run`.
   Verify that only `@santi020k/site` is publishable. Test a minimal install without optional peers, then
   build and audit the Astro fixture with the layout dependencies and Sharp installed.
2. Follow [Releasing](../CONTRIBUTING.md#releasing). Confirm the registry integrity, trusted publisher and Git tag.
   Test all four imports from npm before adding migration notices to the standalone names.
3. Follow the [migration guide](../packages/site/README.md#moving-from-standalone-packages) in the pilots.

## 0.6.0 · Pilot on two sites

Try the published package in one product site with the local feedback mock and one documentation site
with long tables. Check a submission and a vote offline, confirm the mock is absent from production,
and compare icons, routes and metadata with each site's previous build. Test light and dark modes on
desktop and mobile. Use the pilot results to decide which package changes justify this minor release.

## 1.0.0 · Compatibility

Upgrade both pilots from 0.6.0 using only the documented steps. Check the public imports, layout props,
feedback errors, audit findings and generated icon names against the previous version. Resolve any
undocumented differences. Require both pilots to build, pass their browser tests and return to the
previous version with their saved lockfiles before approving v1.
