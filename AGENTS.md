# Site repository instructions

- Keep every consuming product's copy, visual palette, brand artwork, and custom demos inside that product's repository; `@santi020k/site-*` owns only the shared Astro shell, Observatory feedback client, artifact/Playwright verification contracts, and brand SVG/icon derivation helpers.
- `apps/website` dogfoods `@santi020k/site-astro`, `@santi020k/site-verify`, and `@santi020k/site-brand` directly so regressions fail inside this repository before release.
- Never embed secrets or private API credentials in client bundles or generated static artifacts.
- `tsc` is TypeScript 7 (`typescript-7` in the catalog). It has no JavaScript API, so `typescript` resolves to Microsoft's TypeScript 6 package for `astro check` and knip. Drop the alias once those tools support 7.
- Run `pnpm check` before handoff.
