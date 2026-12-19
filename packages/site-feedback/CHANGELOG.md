# @santi020k/site-feedback

## 0.4.0

- Released with its version group.

## 0.3.0

- Released with its version group.

## 0.2.0

### Minor Changes

- Match the public Observatory feedback contract: `ObservatoryFeedbackError` carries the Observatory error `code`, submissions send the Turnstile token and honeypot field, `toggleVote` and `listPublicIdeas` send a stable anonymous `X-Feedback-Voter`, and requests time out after 10 seconds by default (`timeoutMs`, `0` disables it). `FeedbackCategory` stays as an alias of `FeedbackType`, and `createLocalFeedbackVitePlugin` serves an in-memory copy of the routes for local development.

### Patch Changes

- Packages now ship their TypeScript sources, so source maps and go-to-definition resolve to real files.

## 0.1.0

### Minor Changes

- Initial release.
