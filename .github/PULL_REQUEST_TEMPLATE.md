## Outcome

Describe the user-visible or operational result of this pull request.

## Verification

- [ ] `pnpm verify`
- [ ] Light and dark screenshots are included for visual changes to the shell, legal pages, or brand assets
- [ ] No feedback token, Turnstile secret, or production feedback record appears in the diff or logs

## Release and consumer safety

- [ ] Package-facing changes include a change file from `quality release add`, or this PR is labeled `skip-changelog`
- [ ] Consuming sites keep their own brand colors, copy, and landing pages; the shared shell stays brand-neutral
- [ ] New audit findings or integration defaults are noted, because they can fail consumer builds on upgrade
- [ ] Release PRs include upgrade notes for consuming websites
