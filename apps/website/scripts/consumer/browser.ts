import { createBrowserVoterToken, createObservatoryFeedbackClient } from "@santi020k/site/feedback";

const client = createObservatoryFeedbackClient({
  apiBaseUrl: window.location.origin,
  maxResponseBytes: 4 * 1024 * 1024,
  projectSlug: "site",
  voterToken: createBrowserVoterToken("site.feedback.voter"),
});
void client.getProjectConfig({ maxResponseBytes: 16_384, timeoutMs: 5_000 });
