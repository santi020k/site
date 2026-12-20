---
"@santi020k/site": minor
---

Set `maxResponseBytes` on a feedback client or a single call to cap the response before JSON parsing. Oversized replies, including HTTP errors, reject with `RESPONSE_TOO_LARGE` and preserve the HTTP status. Existing clients keep their current behavior until they set a limit.
