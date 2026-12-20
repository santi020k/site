---
"@santi020k/site": minor
---

Set `timeoutMs` per feedback request. Timeouts cover slow response bodies and cancellation also works with custom fetchers. Cancelled calls skip voter storage. Invalid receipts report the actual HTTP status. Use zero to disable the timer and a whole number of milliseconds up to 2,147,483,647 to enable it.
