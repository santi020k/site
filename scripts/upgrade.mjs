// Run the published client against the packed middleware, then reverse their roles.
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";

const [candidate, baseline] = await Promise.all(
  ["@santi020k/site", "previous-site"].map((name) => import(`${name}/feedback`)),
);

const projectSlug = "fixture";
const idea = {
  id: "one",
  createdAt: "2026-01-01T00:00:00Z",
  description: "Keep this idea on the board.",
  locale: "en",
  status: "planned",
  title: "One idea",
  voteCount: 0,
};

async function checkTransition(from, to) {
  const writes = [];
  const plugin = to.createLocalFeedbackVitePlugin({ projectSlug, seedItems: [idea] });
  const server = createServer();
  plugin.configureServer({
    middlewares: {
      use(handler) {
        server.on("request", (req, res) => {
          if (req.method === "POST") writes.push({ url: req.url, voter: req.headers["x-feedback-voter"] });
          handler(req, res, () => res.writeHead(404).end());
        });
      },
    },
  });
  try {
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const apiBaseUrl = `http://127.0.0.1:${server.address().port}`;
    let stored = null;
    const storage = () => ({
      getItem: (key) => (key === "board" ? stored : null),
      setItem(key, value) {
        assert.equal(key, "board");
        stored = String(value);
      },
    });
    const makeClient = (api) =>
      api.createObservatoryFeedbackClient({
        apiBaseUrl,
        projectSlug,
        voterToken: api.createBrowserVoterToken("board", storage),
      });
    const first = makeClient(from);
    // The write succeeds before the response is rejected. Refresh with the other client.
    await assert.rejects(first.toggleVote(idea.id, { maxResponseBytes: 1 }), {
      code: "RESPONSE_TOO_LARGE",
      status: 200,
    });
    const next = makeClient(to);
    const [saved] = await next.listPublicIdeas();
    assert.equal(saved.hasVoted, true);
    assert.equal(saved.voteCount, 1);
    await assert.rejects(next.submitFeedback({ ...idea, type: "idea" }, { maxResponseBytes: 1 }), {
      code: "RESPONSE_TOO_LARGE",
      status: 201,
    });
    assert.ok(stored);
    assert.deepEqual(writes, [
      { url: "/api/feedback/projects/fixture/items/one/vote", voter: stored },
      { url: "/api/feedback/projects/fixture/items", voter: undefined },
    ]);
    const anonymous = to.createObservatoryFeedbackClient({
      apiBaseUrl,
      projectSlug,
      voterToken: to.createBrowserVoterToken("blocked", () => {
        throw new Error("No storage");
      }),
    });
    assert.equal((await anonymous.listPublicIdeas())[0].hasVoted, false);
    await anonymous.toggleVote(idea.id);
    assert.equal((await anonymous.listPublicIdeas())[0].hasVoted, true);
  } finally {
    server.close();
    server.closeAllConnections();
  }
}
await checkTransition(baseline, candidate);
await checkTransition(candidate, baseline);
console.log("Site upgrade and rollback preserved votes, blocked-storage fallback and single submissions.");
