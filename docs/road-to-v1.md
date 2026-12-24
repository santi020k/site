# Compatibility in Site 1.x

The compatibility baseline is [Site 1.0.0](https://github.com/santi020k/site/releases/tag/v1.0.0).
Use the [release workflow](../CONTRIBUTING.md#releasing) to prepare the new version.

## Public surface

| Area         | Keep compatible through 1.x                                                                                                                                               |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Imports      | `@santi020k/site/astro`, `/feedback`, `/brand` and `/verify`, including their public types                                                                                |
| Astro        | `SiteDocument.astro`, `LegalShell.astro`, layout props, named slots, `#main-content`, the shell stylesheet path and its width and gutter variables                        |
| Feedback     | Request methods, HTTP status and error codes, cancellation reasons, stored voter identity, anonymous submissions, ten-second default timeout and optional response limits |
| Brand        | `mask-icon.svg`, `maskable-icon.svg` and `apple-touch-icon.png` with a default size of 180 pixels                                                                         |
| Verification | Audit finding codes, route reports, static preview redirects and header handling                                                                                          |

Use documented exports. Internal file paths, generated bundle names, error prose and exact CSS
measurements may change. Removals, new required arguments and incompatible behavior require a
major release. Keep the current peer ranges and Node minimum unless a reviewed change explains
the migration.

## Upgrade and recovery

Preserve theme and voter storage keys. Keep voter IDs to 16–200 visible ASCII characters. A failed
custom voter provider allows an anonymous board read and prevents a vote. The built-in provider
keeps an in-memory identity when storage is blocked. If a receipt is lost, refresh the board or
retain the draft before offering another write. See [feedback recovery](../packages/site/docs/feedback.md#recovering-after-a-write).

Make the build directory self-contained. The preview and audit ignore links to outside files
and aliases to host configuration. Use the normal browser scroll behavior for reduced motion.

## Release checks

1. Run `pnpm check` with Chromium installed. Check the keyboard skip link, wide tables, both
   themes and narrow screens. Review the audit and package checks.
2. Run `pnpm run check:consumer`. This builds an isolated Astro site from the tarball, verifies
   slots, styles, icons and preview headers, and checks that the production preview has no mock
   feedback API. It compares ESM exports, TypeScript declarations, props and package metadata
   with 1.0.0, and builds the shell with Lumen 6 and Lumen 7. The local client and middleware
   trade versions to test both directions of a change.
3. Review the release PR and generated changelog. After publication, verify the release tag,
   registry integrity, npm provenance and live documentation revision. Run
   `node scripts/check-consumer.mjs --registry` from that tag.
4. To roll back an application, restore its prior lockfile and manifest and rebuild. Keep user
   storage intact. If a publication is incomplete, rerun the release workflow at the same revision.
   Never move a published tag.
