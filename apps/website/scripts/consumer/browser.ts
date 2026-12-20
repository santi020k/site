import { createObservatoryFeedbackClient } from "@santi020k/site/feedback";

const client = createObservatoryFeedbackClient({ apiBaseUrl: window.location.origin, projectSlug: "site" });
void client.getProjectConfig();
