import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createLocalFeedbackVitePlugin, createObservatoryFeedbackClient } from "../src/index.js";

describe("@santi020k/site-feedback", () => {
  it("lists ideas, submits moderated feedback, and toggles votes", async () => {
    const requests: { method: string; url: string }[] = [];
    const fetcher: typeof globalThis.fetch = (input, init) => {
      let url: string;
      if (typeof input === "string") {
        url = input;
      } else if (input instanceof URL) {
        url = input.href;
      } else {
        url = input.url;
      }
      const method = init?.method ?? "GET";
      requests.push({ method, url });

      if (method === "GET") {
        return Promise.resolve(
          Response.json({
            items: [
              {
                category: "idea",
                createdAt: "2026-12-18T00:00:00.000Z",
                details: "Add keyboard shortcuts",
                id: "fb_1",
                locale: "en",
                status: "planned",
                title: "Shortcuts",
                votes: 7,
              },
            ],
          }),
        );
      }
      if (url.endsWith("/vote")) {
        return Promise.resolve(Response.json({ voted: true, votes: 8 }));
      }
      return Promise.resolve(Response.json({ id: "fb_2", moderated: true }, { status: 201 }));
    };

    const client = createObservatoryFeedbackClient({
      apiBaseUrl: "https://observatory.santi020k.com/",
      fetcher,
      projectSlug: "coolstead",
    });

    const items = await client.listPublicIdeas({ locale: "en", sort: "votes" });
    assert.equal(items.length, 1);
    assert.equal(items[0]?.id, "fb_1");

    const submitted = await client.submitFeedback({
      category: "bug",
      details: "Fan RPM chart flickers on wake",
      locale: "en",
      title: "Chart wake flicker",
      turnstileToken: "ts-token",
    });
    assert.deepEqual(submitted, { id: "fb_2", moderated: true });

    const vote = await client.toggleVote("fb_1");
    assert.deepEqual(vote, { voted: true, votes: 8 });
    assert.equal(requests.length, 3);
  });

  it("rejects invalid project slugs and creates local Vite plugin cleanly", () => {
    assert.throws(() => createObservatoryFeedbackClient({ apiBaseUrl: "https://example.com", projectSlug: "../bad" }));
    const plugin = createLocalFeedbackVitePlugin({ projectSlug: "doppel" });
    assert.equal(plugin.name, "santi-site-local-feedback:doppel");
  });
});
