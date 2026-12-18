# Security policy

## Supported versions

| Version                              | Receives                                            |
| :----------------------------------- | :-------------------------------------------------- |
| Latest minor of current release line | Bug fixes and security fixes.                       |
| Older minors                         | Upgrade to the latest minor in the same major line. |

All four `@santi020k/site-*` packages share one fixed version number. Santiago Molina maintains releases and approves every publication.

## Security guarantees

- Generated SVGs and HTML templates escape all user-supplied metadata strings.
- `@santi020k/site-feedback` never stores raw IP addresses or exposes admin routes; local mock middleware runs only in Vite dev mode.
- `@santi020k/site-verify` enforces path-traversal containment in static preview servers and checks external links for `rel="noopener noreferrer"`.

## Reporting a vulnerability

Report security issues privately via [GitHub private vulnerability reporting](https://github.com/santi020k/site/security/advisories/new). Reports are acknowledged within five business days.
