# `@santi020k/site/feedback`

Typed client and offline Vite dev middleware for the public Observatory feedback API
(`/api/feedback/projects/<projectSlug>/*`) used by product websites.

## Install

```sh
npm install @santi020k/site
```

## `createObservatoryFeedbackClient(options)`

```ts
import {
  createBrowserVoterToken,
  createObservatoryFeedbackClient,
  ObservatoryFeedbackError,
} from "@santi020k/site/feedback";

const feedback = createObservatoryFeedbackClient({
  // Observatory origin, or "" for same-origin /api/feedback routes (proxied in dev by santiSite()).
  apiBaseUrl: "",
  projectSlug: "coolstead",
  // Stable anonymous id (16-200 chars). Required for votes; lets listPublicIdeas fill `hasVoted`.
  voterToken: createBrowserVoterToken("coolstead.feedback.voter"),
  // Default 10000. 0 disables the timeout.
  timeoutMs: 10_000,
  maxResponseBytes: 16 * 1024,
});

const config = await feedback.getProjectConfig({ timeoutMs: 5_000 }); // { locales, turnstileEnabled, turnstileSiteKey, ... }
const ideas = await feedback.listPublicIdeas({ sort: "top", status: "planned", maxResponseBytes: 4 * 1024 * 1024 });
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

Each method accepts an optional `timeoutMs` for that call. The timer covers the entire response body.
Use a whole number from 0 to 2,147,483,647 milliseconds. Zero disables the timer for that request.
A client with no configured timeout uses 10 seconds. A caller can still cancel using `signal`.

Set `maxResponseBytes` to a positive safe integer to limit the bytes read before parsing JSON.
Omitting it leaves the size unlimited. The example allows 16 KiB for small replies and overrides
that limit with 4 MiB for the ideas list. The client checks unencoded `Content-Length` and counts
actual bytes from the response stream, including error replies and decompressed content.
An oversized response keeps its HTTP status and stops the read.

Cancellation, a timeout or an oversized reply can leave a submission or vote unconfirmed.
Keep the draft and avoid automatic retries, especially for a vote that would toggle again.

Create one voter provider per board and keep your existing storage key so returning visitors keep their votes.
It opens storage on the first read or vote. If storage is blocked, that instance reuses an in-memory UUID.
Configuration and submission requests omit the voter header. For server rendering, use a separate provider per
visitor or leave it out. The client rejects a mismatched project slug or invalid Turnstile settings with
`INVALID_RESPONSE` so the form can stay disabled until setup succeeds.

- `listPublicIdeas({ sort?: "top" | "new", status?, signal?, timeoutMs?, maxResponseBytes? })` returns approved public ideas as
  `PublicFeedbackItem` (`id`, `title`, `description`, `status`, `voteCount`, `hasVoted`, `locale`, `createdAt`,
  `updatedAt`). Malformed items are skipped.
- `submitFeedback(input, { signal?, timeoutMs?, maxResponseBytes? })` sends `{ type, title, description, locale, email?, turnstileToken?, website?,
  source: "website" }`. It checks Observatory's limits before sending (title 5-120 characters, details 20-2000,
  locale 2-12, empty `website` honeypot). Ideas wait for moderation; bugs and messages stay private.
- `toggleVote(itemId, { signal?, timeoutMs?, maxResponseBytes? })` sends the voter token as `X-Feedback-Voter`. Both this call and
  `listPublicIdeas` convert Observatory's numeric vote flags (`0` and `1`) to booleans. Vote counts must be
  nonnegative safe integers. Invalid voting data skips the affected idea or rejects the vote with `INVALID_RESPONSE`.
- `getProjectConfig({ signal?, timeoutMs?, maxResponseBytes? })` returns the project's locales and Turnstile settings.

Use a stable voter ID with 16 to 200 visible ASCII characters. If the provider throws or returns
an unusable ID, board reads continue anonymously. Voting fails locally with `INVALID_VOTER`.
If the API echoes a submitted voter or Turnstile token in an error, the client substitutes a
generic message or `HTTP_ERROR` code for the affected field and preserves the HTTP status.

### Recovering after a write

A timeout, lost connection or unreadable receipt can happen after a successful write. Refresh the
board with the same voter ID before offering another vote. A second toggle can undo the first.
Keep the draft after an uncertain submission and ask the author before resending it. A new idea
may still be awaiting moderation even when the public board does not show it.

### Handling failures

Except for caller cancellation and invalid timeout or byte limits, failures reject with `ObservatoryFeedbackError` (`code`, `status`, and `cause` when present):

| `code`                                                                                                                          | When                                                                                        |
| ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Observatory codes, e.g. `CAPTCHA_FAILED`, `INVALID_FEEDBACK`, `INVALID_LOCALE`, `SUBMISSION_RATE_LIMITED`, `FEEDBACK_NOT_FOUND` | Non-2xx response with an `{ error: { code, message } }` body. `message` is the API message. |
| `HTTP_ERROR`                                                                                                                    | Non-2xx response without a JSON error body.                                                 |
| `INVALID_RESPONSE`                                                                                                              | 2xx response that is not the expected JSON shape.                                           |
| `INVALID_FEEDBACK`, `INVALID_VOTER`                                                                                             | Local validation failed; nothing was sent (`status` is `0`).                                |
| `RESPONSE_TOO_LARGE`                                                                                                            | The declared or streamed response exceeds `maxResponseBytes`.                               |
| `TIMEOUT`                                                                                                                       | No complete response within `timeoutMs`.                                                    |
| `NETWORK_ERROR`                                                                                                                 | The request failed or the response stream could not be read.                                |

Aborting through your own `AbortSignal` rejects with the signal's reason (an `AbortError` by default), the same as
`fetch`. The client never logs, and error messages never include voter or Turnstile tokens. Requests use
`credentials: "omit"`.

## `createLocalFeedbackVitePlugin(options)`

```ts
import { createLocalFeedbackVitePlugin } from "@santi020k/site/feedback";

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
`santiSite({ observatory: { localMock: true, projectSlug } })` from `@santi020k/site/astro`.
