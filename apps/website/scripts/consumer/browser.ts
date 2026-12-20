import { createBrowserVoterToken, createObservatoryFeedbackClient } from "@santi020k/site/feedback";

const client = createObservatoryFeedbackClient({
  apiBaseUrl: window.location.origin,
  projectSlug: "site",
  voterToken: createBrowserVoterToken("site.feedback.voter"),
});
void client.getProjectConfig({ timeoutMs: 5_000 });
