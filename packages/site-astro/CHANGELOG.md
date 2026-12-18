# @santi020k/site-astro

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
