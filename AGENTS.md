# Site repository instructions

- Keep every consuming product's copy, visual palette, brand artwork, and custom demos inside that product's repository; `@santi020k/site` owns only the shared Astro shell, Observatory feedback client, artifact/Playwright verification contracts, and brand SVG/icon derivation helpers.
- `apps/website` dogfoods the `@santi020k/site` subpaths directly so regressions fail inside this repository before release.
- Never embed secrets or private API credentials in client bundles or generated static artifacts.
- Run `pnpm check` before handoff.
