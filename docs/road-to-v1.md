# Site release plan

These are proposed milestones for all four packages. Record the commit, package versions and test results
in each release pull request. Keep later changes out of the current release until its checks pass.

## 0.4.0 · First npm install

[PR #2](https://github.com/santi020k/site/pull/2) prepares the preview server and audit changes.
Verify that the preview applies `_headers`, hides the configuration files and reports a blocked script
in `consoleErrors`. Check that a malformed rule produces `invalid-headers-file`.

The GitHub tag `v0.3.0` exists, but npm had none of the four packages at planning time.
On the later 0.3.0 checkout, `quality release publish --dry-run` stops because the tag already exists.
Leave that tag intact. Use the reviewed 0.4.0 merge for the first publication.

1. In a clean checkout of that merge, run `quality release check`, `pnpm check` and
   `quality release publish --dry-run`. Confirm all four versions agree and the proposed tag is absent.
2. Run `pnpm run check:consumer`. It builds and packs the four packages, then uses npm to install the
   tarballs in a temporary Astro project with the website's versions of Astro, Lumen UI and OG.
   It checks the documented exports and feedback dependency, generates icons, builds the document and
   legal shells and audits the output. npm needs registry access for any uncached dependencies.
3. Follow [Releasing](../CONTRIBUTING.md#releasing) for the first owner publication and trusted publishing.
   If interrupted, check which versions npm serves, finish only the missing ones from the same commit and
   rerun its Release workflow. Verify the tag points to that commit and repeat the install from npm.

### Before switching the guides to npm

Run `pnpm run pack:local` to create the same files that the isolated install uses. Copy the versioned
tarballs into a fresh project using both quickstart tabs and run `npm ci` with its new lockfile.
After every package is available at the same version, repeat the install from the registry. Only then
add npm links and registry commands to the guides, metadata and browser checks. Keep the local path
for testing changes before publication.

## 0.5.0 · Pilot on two sites

Try the published packages in one product site with the local feedback mock and one documentation site
with long tables. Check a submission and a vote offline, confirm the mock is absent from production,
and compare icons, routes and metadata with each site's previous build. Test light and dark modes on
desktop and mobile. Use the pilot results to decide which package changes justify this minor release.

## 1.0.0 · Compatibility

Upgrade both pilots from 0.5.0 using only the documented steps. Check the public imports, layout props,
feedback errors, audit findings and generated icon names against the previous version. Resolve any
undocumented differences. Require both pilots to build, pass their browser tests and return to the
previous version with their saved lockfiles before approving v1.
