# @santi020k/site-astro

## 0.4.0

### Patch Changes

- Let wide Markdown tables scroll inside the page with visible keyboard focus in `SiteDocument`. Repeated headings now produce distinct default labels for each table. ([#4](https://github.com/santi020k/site/pull/4))

- Updated dependency: @santi020k/site-feedback@0.4.0

## 0.3.0

### Minor Changes

- `scrollableTables()` is a Sätteri hast plugin for Astro 7 Markdown that wraps every table in a labelled, keyboard-focusable scroll region, so wide tables scroll on phones instead of overflowing the page and pass axe-core's `scrollable-region-focusable` rule. Region names come from the heading above each table and stay unique. ([4ae0d41](https://github.com/santi020k/site/commit/4ae0d41de7176702ea6da370d6d4200892cc82f9))

### Patch Changes

- Updated dependency: @santi020k/site-feedback@0.3.0

## 0.2.0

### Minor Changes

- Local Observatory feedback for `astro dev`: `feedback.localMock` serves an in-memory copy of the feedback routes, and `feedback.apiOrigin` proxies `/api/feedback` to a running Observatory API. Builds and previews are unaffected. Lumen phone flags and number metadata load as their own cacheable chunks.

    - **Breaking:** the `astro` peer range is now `>=7.0.0 <8`, because the chunking relies on Vite 8 Rolldown `codeSplitting`.

### Patch Changes

- Packages now ship their TypeScript sources, so source maps and go-to-definition resolve to real files.

- Updated dependency: @santi020k/site-feedback@0.2.0

## 0.1.0

### Minor Changes

- Initial release.
