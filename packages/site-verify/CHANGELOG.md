# @santi020k/site-verify

## 0.2.0

### Minor Changes

- `startPreviewServer` answers an extension-free directory path with a 307 to its trailing-slash URL, like Cloudflare `auto-trailing-slash`, keeps the query string, and collapses leading slashes so a crafted path cannot redirect to another host. The metadata audit covers more cases.

### Patch Changes

- Packages now ship their TypeScript sources, so source maps and go-to-definition resolve to real files.

## 0.1.0

### Minor Changes

- Initial release.
