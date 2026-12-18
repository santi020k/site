# `@santi020k/site-feedback`

Typed public feedback board client and offline Vite dev middleware for Observatory-backed product sites:

- `createObservatoryFeedbackClient`: Lists approved public ideas, submits moderated feedback items (ideas, bugs, private notes), and toggles hashed votes.
- `createLocalFeedbackVitePlugin`: Drop-in Vite dev middleware serving `/api/feedback/*` locally with in-memory items so sites develop and test without a live Observatory backend.

## Install

```sh
pnpm add @santi020k/site-feedback
```
