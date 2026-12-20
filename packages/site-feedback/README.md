# `@santi020k/site-feedback`

Typed client and offline Vite dev middleware for the public Observatory feedback API
(`/api/feedback/projects/<projectSlug>/*`) used by product websites.

## Install

[Build the local packages](https://site.santi020k.com/quickstart/#install) and install `@santi020k/site-feedback`.

## `createObservatoryFeedbackClient(options)`

```ts
import { createObservatoryFeedbackClient, ObservatoryFeedbackError } from "@santi020k/site-feedback";

const feedback = createObservatoryFeedbackClient({
  // Observatory origin, or "" for same-origin /api/feedback routes (proxied in dev by santiSite()).
  apiBaseUrl: "",
  projectSlug: "coolstead",
  // Stable anonymous id (16-200 chars). Required for votes; lets listPublicIdeas fill `hasVoted`.
  voterToken: () => {
    const key = "coolstead.feedback.voter";
    const existing = localStorage.getItem(key);
    if (existing) return existing;
    const token = crypto.randomUUID();
    localStorage.setItem(key, token);
    return token;
  },
  // Default 10000. 0 disables the timeout.
  timeoutMs: 10_000,
});

const config = await feedback.getProjectConfig(); // { locales, turnstileEnabled, turnstileSiteKey, ... }
const ideas = await feedback.listPublicIdeas({ sort: "top", status: "planned" });
const { hasVoted, voteCount } = await feedback.toggleVote("idea-id");

try {
  const { id, isPrivate, moderationStatus } = await feedback.submitFeedback({
    description: "The fan chart flickers after the Mac wakes from sleep.",
    locale: "en",
    title: "Chart flickers after wake",
    turnstileToken, // from the Turnstile widget when config.turnstileEnabled
    type: "bug", // "idea" | "bug" | "message"
  });
} catch (error) {
  if (error instanceof ObservatoryFeedbackError && error.code === "SUBMISSION_RATE_LIMITED") {
    // Show the daily limit message.
  }
}
```

- `listPublicIdeas({ sort?: "top" | "new", status?, signal? })` returns approved public ideas as
  `PublicFeedbackItem` (`id`, `title`, `description`, `status`, `voteCount`, `hasVoted`, `locale`, `createdAt`,
  `updatedAt`). Malformed items are skipped.
- `submitFeedback(input, { signal? })` sends `{ type, title, description, locale, email?, turnstileToken?, website?,
  source: "website" }`. It checks Observatory's limits before sending (title 5-120 characters, details 20-2000,
  locale 2-12, empty `website` honeypot). Ideas wait for moderation; bugs and messages stay private.
- `toggleVote(itemId, { signal? })` sends the voter token as `X-Feedback-Voter`. Both this call and
  `listPublicIdeas` convert Observatory's numeric vote flags (`0` and `1`) to booleans. Vote counts must be
  nonnegative safe integers. Invalid voting data skips the affected idea or rejects the vote with `INVALID_RESPONSE`.
- `getProjectConfig({ signal? })` returns the project's locales and Turnstile settings.

Every failure rejects with `ObservatoryFeedbackError` (`code`, `status`, and `cause` when present):

| `code`                                                                                                                          | When                                                                                        |
| ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Observatory codes, e.g. `CAPTCHA_FAILED`, `INVALID_FEEDBACK`, `INVALID_LOCALE`, `SUBMISSION_RATE_LIMITED`, `FEEDBACK_NOT_FOUND` | Non-2xx response with an `{ error: { code, message } }` body. `message` is the API message. |
| `HTTP_ERROR`                                                                                                                    | Non-2xx response without a JSON error body.                                                 |
| `INVALID_RESPONSE`                                                                                                              | 2xx response that is not the expected JSON shape.                                           |
| `INVALID_FEEDBACK`, `INVALID_VOTER`                                                                                             | Local validation failed; nothing was sent (`status` is `0`).                                |
| `TIMEOUT`                                                                                                                       | No complete response within `timeoutMs`.                                                    |
| `NETWORK_ERROR`                                                                                                                 | `fetch` failed (offline, DNS, CORS).                                                        |

Aborting through your own `AbortSignal` rejects with the signal's reason (an `AbortError` by default), the same as
`fetch`. The client never logs, and error messages never include voter or Turnstile tokens. Requests use
`credentials: "omit"`.

## `createLocalFeedbackVitePlugin(options)`

```ts
import { createLocalFeedbackVitePlugin } from "@santi020k/site-feedback";

export default {
  plugins: [
    createLocalFeedbackVitePlugin({
      locales: ["en", "es"],
      projectSlug: "coolstead",
      seedItems: [
        {
          createdAt: "2026-12-01T00:00:00.000Z",
          description: "Group related settings.",
          id: "seed-1",
          locale: "en",
          status: "planned",
          title: "Settings groups",
          voteCount: 4,
        },
      ],
    }),
  ],
};
```

A Vite plugin with `apply: "serve"`, so it never runs during builds. It mirrors the public Observatory routes for
`projectSlug` in memory: `GET /config`, `GET /items` (`sort`, `status`, per-voter `hasVoted`), `POST /items`
(same validation, 32 KB body limit; submissions are accepted as pending and not listed), and
`POST /items/:id/vote` (requires `X-Feedback-Voter`). Errors use the Observatory `{ error: { code, message } }`
shape. Requests for other paths, including other project slugs, go to the next middleware. With Astro, prefer
`santiSite({ observatory: { localMock: true, projectSlug } })` from `@santi020k/site-astro`.
