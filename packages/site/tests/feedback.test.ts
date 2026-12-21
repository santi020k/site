import assert from "node:assert/strict";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { after, before, describe, it, mock } from "node:test";
import {
  createBrowserVoterToken,
  createLocalFeedbackVitePlugin,
  createObservatoryFeedbackClient,
  ObservatoryFeedbackError,
  type PublicFeedbackItem,
} from "../src/feedback/index.js";

const VOTER = "voter-0123456789abcdef";
const TURNSTILE = "turnstile-secret-token-value";

interface RecordedRequest {
  body: string | undefined;
  headers: Headers;
  method: string;
  url: string;
}

function recordingFetcher(respond: (request: RecordedRequest) => Response | Promise<Response>): {
  fetcher: typeof globalThis.fetch;
  requests: RecordedRequest[];
} {
  const requests: RecordedRequest[] = [];
  const fetcher: typeof globalThis.fetch = (input, init) => {
    let url: string;
    if (typeof input === "string") {
      url = input;
    } else if (input instanceof URL) {
      url = input.href;
    } else {
      url = input.url;
    }
    const request: RecordedRequest = {
      body: typeof init?.body === "string" ? init.body : undefined,
      headers: new Headers(init?.headers),
      method: init?.method ?? "GET",
      url,
    };
    requests.push(request);
    return Promise.resolve(respond(request));
  };
  return { fetcher, requests };
}

const IDEA = {
  createdAt: "2026-12-18T00:00:00.000Z",
  description: "Add keyboard shortcuts for every board action",
  hasVoted: true,
  id: "fb_1",
  locale: "en",
  status: "planned",
  title: "Shortcuts",
  updatedAt: "2026-12-18T01:00:00.000Z",
  voteCount: 7,
} satisfies PublicFeedbackItem;

async function rejectsWithCode(
  promise: Promise<unknown>,
  code: string,
  status?: number,
): Promise<ObservatoryFeedbackError> {
  try {
    await promise;
  } catch (error) {
    assert.ok(error instanceof ObservatoryFeedbackError, `expected ObservatoryFeedbackError, got ${String(error)}`);
    assert.equal(error.code, code);
    if (status !== undefined) assert.equal(error.status, status);
    return error;
  }
  assert.fail(`expected rejection with ${code}`);
}

describe("createBrowserVoterToken", () => {
  it("uses the product storage key lazily and replaces invalid headers", () => {
    const values = new Map([
      ["existing", VOTER],
      ["broken", "a long invalid\nheader"],
    ]);
    let reads = 0;
    const storage = () => ({
      getItem(key: string) {
        reads += 1;
        return values.get(key) ?? null;
      },
      setItem(key: string, value: string) {
        values.set(key, value);
      },
    });
    const getToken = createBrowserVoterToken("existing", storage);
    assert.equal(reads, 0);
    assert.equal(getToken(), VOTER);
    for (const key of ["new", "broken"]) {
      const token = createBrowserVoterToken(key, storage)();
      assert.match(token, /^[a-f0-9-]{36}$/u);
      assert.equal(values.get(key), token);
      assert.equal(createBrowserVoterToken(key, storage)(), token);
    }
    assert.throws(() => createBrowserVoterToken(" "), TypeError);
  });

  it("keeps a single anonymous vote identity if storage access or writes fail", async () => {
    const blocked = (): never => {
      throw new Error("Storage unavailable");
    };
    await Promise.all(
      [blocked, () => ({ getItem: () => null, setItem: blocked })].map(async (storage) => {
        const { fetcher, requests } = recordingFetcher(({ method }) =>
          Response.json({ data: method === "GET" ? { items: [] } : { hasVoted: true, voteCount: 1 } }),
        );
        const voterToken = createBrowserVoterToken("example.voter", storage);
        const client = createObservatoryFeedbackClient({ apiBaseUrl: "", fetcher, projectSlug: "example", voterToken });
        await Promise.all([client.listPublicIdeas(), client.toggleVote("one")]);
        assert.equal(requests[0]?.headers.get("X-Feedback-Voter"), voterToken());
        assert.equal(requests[1]?.headers.get("X-Feedback-Voter"), voterToken());
        assert.notEqual(createBrowserVoterToken("example.voter", storage)(), voterToken());
      }),
    );
  });
});

describe("createObservatoryFeedbackClient", () => {
  it("rejects another project or malformed Turnstile settings", async () => {
    const validProject = { slug: "example", turnstileEnabled: true, turnstileSiteKey: "test-key" };
    const valid = recordingFetcher(() => Response.json({ data: { project: validProject } }));
    const configured = createObservatoryFeedbackClient({
      apiBaseUrl: "",
      fetcher: valid.fetcher,
      projectSlug: "example",
    });
    assert.equal((await configured.getProjectConfig()).turnstileSiteKey, "test-key");
    const invalid = [
      { slug: "another", turnstileEnabled: false },
      { slug: "example", turnstileEnabled: "false" },
      { slug: "example", turnstileEnabled: true, turnstileSiteKey: null },
      { slug: "example", turnstileEnabled: true, turnstileSiteKey: "  " },
      { slug: "example", turnstileEnabled: false, turnstileSiteKey: 42 },
    ];
    await Promise.all(
      invalid.map((project) => {
        const { fetcher } = recordingFetcher(() => Response.json({ data: { project } }));
        const client = createObservatoryFeedbackClient({ apiBaseUrl: "", fetcher, projectSlug: "example" });
        return rejectsWithCode(client.getProjectConfig(), "INVALID_RESPONSE", 200);
      }),
    );
  });

  it("talks to the real Observatory project routes and unwraps the data envelope", async () => {
    const { fetcher, requests } = recordingFetcher((request) => {
      if (request.url.endsWith("/vote")) return Response.json({ data: { hasVoted: true, voteCount: 8 } });
      if (request.method === "POST") {
        return Response.json(
          { data: { item: { id: "fb_2", isPrivate: true, moderationStatus: "pending" } } },
          {
            status: 201,
          },
        );
      }
      return Response.json({ data: { items: [IDEA, { id: 42 }, { ...IDEA, id: "fb_bad", status: "bogus" }] } });
    });

    const client = createObservatoryFeedbackClient({
      apiBaseUrl: "https://observatory.santi020k.com/",
      fetcher,
      projectSlug: "coolstead",
      voterToken: () => VOTER,
    });

    const items = await client.listPublicIdeas({ sort: "top", status: "planned" });
    assert.deepEqual(items, [IDEA], "malformed items are dropped");
    assert.equal(
      requests[0]?.url,
      "https://observatory.santi020k.com/api/feedback/projects/coolstead/items?sort=top&status=planned",
    );
    assert.equal(requests[0]?.headers.get("x-feedback-voter"), VOTER);

    const submitted = await client.submitFeedback({
      description: "  The fan RPM chart flickers after the Mac wakes.  ",
      email: " person@example.com ",
      locale: "en",
      title: "Chart wake flicker",
      turnstileToken: TURNSTILE,
      type: "bug",
    });
    assert.deepEqual(submitted, { id: "fb_2", isPrivate: true, moderationStatus: "pending" });
    const submitRequest = requests[1];
    assert.equal(submitRequest?.url, "https://observatory.santi020k.com/api/feedback/projects/coolstead/items");
    assert.equal(submitRequest?.headers.get("content-type"), "application/json");
    assert.equal(submitRequest?.headers.get("cf-turnstile-response"), null, "Turnstile token goes in the body");
    assert.deepEqual(JSON.parse(submitRequest?.body ?? "{}"), {
      description: "The fan RPM chart flickers after the Mac wakes.",
      email: "person@example.com",
      locale: "en",
      source: "website",
      title: "Chart wake flicker",
      turnstileToken: TURNSTILE,
      type: "bug",
    });

    const vote = await client.toggleVote("fb 1/x");
    assert.deepEqual(vote, { hasVoted: true, voteCount: 8 });
    assert.equal(
      requests[2]?.url,
      "https://observatory.santi020k.com/api/feedback/projects/coolstead/items/fb%201%2Fx/vote",
    );
    assert.equal(requests[2]?.headers.get("x-feedback-voter"), VOTER);
  });

  it("keeps the same vote state when Observatory returns SQLite flags or JSON booleans", async () => {
    for (const flag of [0, 1, false, true]) {
      const vote = { hasVoted: flag, voteCount: flag ? 1 : 0 };
      const expected = { hasVoted: Boolean(flag), voteCount: vote.voteCount };
      const { fetcher } = recordingFetcher(({ method }) =>
        Response.json({ data: method === "GET" ? { items: [{ ...IDEA, ...vote }] } : vote }),
      );
      const client = createObservatoryFeedbackClient({
        apiBaseUrl: "",
        fetcher,
        projectSlug: "coolstead",
        voterToken: VOTER,
      });
      assert.deepEqual(await client.toggleVote(IDEA.id), expected);
      assert.deepEqual(await client.listPublicIdeas(), [{ ...IDEA, ...expected }]);
    }
  });

  it("skips ideas with malformed voting data and rejects invalid vote receipts", async () => {
    const malformed = [
      ...[2, "0", null, undefined].map((hasVoted) => ({ hasVoted, voteCount: 1 })),
      ...[-1, 0.5, Number.MAX_SAFE_INTEGER + 1, "7", null, undefined].map((voteCount) => ({
        hasVoted: true,
        voteCount,
      })),
    ];
    for (const vote of malformed) {
      const { fetcher } = recordingFetcher(({ method }) =>
        Response.json({ data: method === "GET" ? { items: [IDEA, { ...IDEA, ...vote }] } : vote }),
      );
      const client = createObservatoryFeedbackClient({
        apiBaseUrl: "",
        fetcher,
        projectSlug: "coolstead",
        voterToken: VOTER,
      });
      assert.deepEqual(await client.listPublicIdeas(), [IDEA]);
      await rejectsWithCode(client.toggleVote(IDEA.id), "INVALID_RESPONSE", 200);
    }
  });

  it("supports same-origin base URLs and omits invalid voter tokens from list requests", async () => {
    const { fetcher, requests } = recordingFetcher(() => Response.json({ data: { items: [] } }));
    const client = createObservatoryFeedbackClient({
      apiBaseUrl: "",
      fetcher,
      projectSlug: "doppel",
      voterToken: "short",
    });
    assert.deepEqual(await client.listPublicIdeas(), []);
    assert.equal(requests[0]?.url, "/api/feedback/projects/doppel/items");
    assert.equal(requests[0]?.headers.has("x-feedback-voter"), false);
  });

  it("validates input locally without sending requests", async () => {
    const { fetcher, requests } = recordingFetcher(() => Response.json({}));
    assert.throws(() => createObservatoryFeedbackClient({ apiBaseUrl: "https://example.com", projectSlug: "../bad" }));

    const client = createObservatoryFeedbackClient({
      apiBaseUrl: "https://example.com",
      fetcher,
      projectSlug: "doppel",
    });
    await rejectsWithCode(
      client.submitFeedback({ description: "Too short", locale: "en", title: "Hey", type: "idea" }),
      "INVALID_FEEDBACK",
      0,
    );
    await rejectsWithCode(client.toggleVote("fb_1"), "INVALID_VOTER", 0);
    assert.equal(requests.length, 0);
  });

  it("maps Observatory error envelopes, non-JSON failures, and malformed success bodies", async () => {
    const responses = [
      Response.json(
        { error: { code: "CAPTCHA_FAILED", message: "Spam protection could not verify." } },
        { status: 403 },
      ),
      new Response("<html>Bad gateway</html>", { headers: { "Content-Type": "text/html" }, status: 502 }),
      new Response("", { status: 500 }),
      new Response("not json", { status: 200 }),
      Response.json({ items: [] }),
    ];
    const { fetcher } = recordingFetcher(() => {
      const next = responses.shift();
      assert.ok(next);
      return next;
    });
    const client = createObservatoryFeedbackClient({
      apiBaseUrl: "https://example.com",
      fetcher,
      projectSlug: "doppel",
    });
    const submission = {
      description: "Please add a dark mode toggle for the dashboard.",
      locale: "en",
      title: "Dark mode toggle",
      turnstileToken: TURNSTILE,
      type: "idea" as const,
    };

    const captcha = await rejectsWithCode(client.submitFeedback(submission), "CAPTCHA_FAILED", 403);
    assert.equal(captcha.message, "Spam protection could not verify.");
    assert.ok(!captcha.message.includes(TURNSTILE));

    await rejectsWithCode(client.listPublicIdeas(), "HTTP_ERROR", 502);
    await rejectsWithCode(client.listPublicIdeas(), "HTTP_ERROR", 500);
    await rejectsWithCode(client.listPublicIdeas(), "INVALID_RESPONSE", 200);
    await rejectsWithCode(client.listPublicIdeas(), "INVALID_RESPONSE", 200);
  });

  it("omits unsafe voter headers from reads and rejects votes before dispatch", async () => {
    const { fetcher, requests } = recordingFetcher(() => Response.json({ data: { items: [] } }));
    for (const voterToken of [
      `${VOTER}\nextra`,
      `${VOTER}🔑`,
      () => {
        throw new Error("storage blocked");
      },
    ]) {
      const client = createObservatoryFeedbackClient({ apiBaseUrl: "", fetcher, projectSlug: "example", voterToken });
      assert.deepEqual(await client.listPublicIdeas(), []);
      await rejectsWithCode(client.toggleVote("idea"), "INVALID_VOTER", 0);
    }
    assert.equal(requests.length, 3);
    for (const request of requests) assert.equal(request.headers.has("x-feedback-voter"), false);
  });

  it("keeps echoed tokens out of API errors while preserving safe codes and statuses", async () => {
    const { fetcher, requests } = recordingFetcher(({ headers }) => {
      const error = headers.has("x-feedback-voter")
        ? { code: VOTER, message: `Invalid voter ${VOTER}` }
        : { code: "CAPTCHA_FAILED", message: `Rejected ${TURNSTILE}` };
      return Response.json({ error }, { status: 403 });
    });
    const client = createObservatoryFeedbackClient({
      apiBaseUrl: "",
      fetcher,
      projectSlug: "example",
      voterToken: VOTER,
    });
    const vote = await rejectsWithCode(client.toggleVote("idea"), "HTTP_ERROR", 403);
    const receipt = await rejectsWithCode(
      client.submitFeedback({ ...IDEA, turnstileToken: TURNSTILE, type: "idea" }),
      "CAPTCHA_FAILED",
      403,
    );
    assert.ok(!vote.message.includes(VOTER));
    assert.ok(!receipt.message.includes(TURNSTILE));
    assert.equal(requests.length, 2);
    assert.equal(requests[1]?.headers.has("x-feedback-voter"), false);
  });

  it("keeps non-JSON response text out of error causes", async () => {
    const client = createObservatoryFeedbackClient({
      apiBaseUrl: "",
      fetcher: () => Promise.resolve(new Response(TURNSTILE, { status: 502 })),
      projectSlug: "example",
    });
    const error = await rejectsWithCode(
      client.submitFeedback({ ...IDEA, turnstileToken: TURNSTILE, type: "idea" }),
      "HTTP_ERROR",
      502,
    );
    assert.equal(error.cause, undefined);
    assert.ok(!error.message.includes(TURNSTILE));
  });

  it("wraps network failures and never logs or leaks tokens", async () => {
    const spies = (["debug", "error", "info", "log", "warn"] as const).map((method) =>
      mock.method(globalThis.console, method, () => undefined),
    );
    try {
      const client = createObservatoryFeedbackClient({
        apiBaseUrl: "https://example.com",
        fetcher: () => Promise.reject(new TypeError("fetch failed")),
        projectSlug: "doppel",
        voterToken: VOTER,
      });
      const failure = await rejectsWithCode(client.toggleVote("fb_1"), "NETWORK_ERROR", 0);
      assert.ok(failure.cause instanceof TypeError);
      const submitFailure = await rejectsWithCode(
        client.submitFeedback({
          description: "Please add a dark mode toggle for the dashboard.",
          locale: "en",
          title: "Dark mode toggle",
          turnstileToken: TURNSTILE,
          type: "idea",
        }),
        "NETWORK_ERROR",
      );
      for (const error of [failure, submitFailure]) {
        const serialized = `${error.message} ${error.stack ?? ""} ${JSON.stringify(error)}`;
        assert.ok(!serialized.includes(VOTER));
        assert.ok(!serialized.includes(TURNSTILE));
      }
      for (const spy of spies) assert.equal(spy.mock.callCount(), 0);
    } finally {
      for (const spy of spies) spy.mock.restore();
    }
  });

  it("limits response bytes before parsing and lets one request override the client limit", async () => {
    const payload = JSON.stringify({ data: { items: [{ ...IDEA, title: "Café ☕" }] } });
    const size = new TextEncoder().encode(payload).byteLength;
    const { fetcher } = recordingFetcher(
      () =>
        new Response(payload, {
          headers: { "Content-Length": "1" },
          status: 202,
        }),
    );
    const client = createObservatoryFeedbackClient({
      apiBaseUrl: "",
      fetcher,
      maxResponseBytes: size - 1,
      projectSlug: "site",
    });
    await rejectsWithCode(client.listPublicIdeas(), "RESPONSE_TOO_LARGE", 202);
    assert.equal((await client.listPublicIdeas({ maxResponseBytes: size }))[0]?.title, "Café ☕");
    await rejectsWithCode(client.listPublicIdeas(), "RESPONSE_TOO_LARGE", 202);
  });

  it("cancels a declared oversized error before reading and never includes its body", async () => {
    let cancelled = false;
    const body = new ReadableStream<Uint8Array>(
      {
        cancel() {
          cancelled = true;
          throw new Error("private content");
        },
        pull() {
          assert.fail("the declared length already exceeds the limit");
        },
      },
      { highWaterMark: 0 },
    );
    const { fetcher } = recordingFetcher(
      () =>
        new Response(body, {
          headers: { "Content-Length": "99999" },
          status: 429,
        }),
    );
    const client = createObservatoryFeedbackClient({ apiBaseUrl: "", fetcher, projectSlug: "site" });
    const error = await rejectsWithCode(client.getProjectConfig({ maxResponseBytes: 128 }), "RESPONSE_TOO_LARGE", 429);
    assert.equal(cancelled, true);
    assert.equal(body.locked, false);
    assert.equal(error.cause, undefined);
    assert.doesNotMatch(error.message, /private content/u);
  });

  it("stops on cumulative streamed bytes, including compressed responses, without waiting for cleanup", {
    timeout: 2000,
  }, async () => {
    let cancelled = false;
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array([1, 2]));
        controller.enqueue(new Uint8Array([3, 4]));
      },
      cancel() {
        cancelled = true;
        return new Promise<void>(() => {
          /* Simulate a pending cancellation on a clone. */
        });
      },
    });
    const headers = { "Content-Encoding": "gzip", "Content-Length": "800" };
    const replies = [new Response(body, { headers }), new Response('{"data":{"items":[]}}', { headers })];
    const { fetcher } = recordingFetcher(() => replies.shift() ?? Response.error());
    const client = createObservatoryFeedbackClient({ apiBaseUrl: "", fetcher, projectSlug: "site" });
    await rejectsWithCode(client.listPublicIdeas({ maxResponseBytes: 3 }), "RESPONSE_TOO_LARGE", 200);
    assert.equal(cancelled, true);
    assert.equal(body.locked, false);
    assert.deepEqual(await client.listPublicIdeas({ maxResponseBytes: 64 }), []);
  });

  it("rejects invalid response limits before starting the transport", async () => {
    const { fetcher, requests } = recordingFetcher(() => Response.error());
    const options = { apiBaseUrl: "", fetcher, projectSlug: "site" };
    const client = createObservatoryFeedbackClient(options);
    for (const maxResponseBytes of [0, -1, 1.1, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1]) {
      assert.throws(() => createObservatoryFeedbackClient({ ...options, maxResponseBytes }), RangeError);
      await assert.rejects(client.getProjectConfig({ maxResponseBytes }), RangeError);
    }
    assert.equal(requests.length, 0);
  });

  it("limits one call through the last response byte and cancels stalled bodies", async () => {
    let cancelled = 0;
    const stream = new ReadableStream<Uint8Array>({
      cancel() {
        cancelled += 1;
        throw new Error("cleanup failed");
      },
    });
    const { fetcher, requests } = recordingFetcher(() => new Response(stream, { status: 202 }));
    const client = createObservatoryFeedbackClient({ apiBaseUrl: "", fetcher, projectSlug: "site", timeoutMs: 0 });
    await rejectsWithCode(client.listPublicIdeas({ timeoutMs: 15 }), "TIMEOUT", 202);
    assert.equal(cancelled, 1);
    assert.equal(stream.locked, false);
    assert.equal(requests.length, 1);
  });

  it("handles a fetcher ignoring cancellation and discards a late response", async () => {
    const controller = new AbortController();
    let finish: ((response: Response) => void) | undefined;
    const { fetcher, requests } = recordingFetcher(
      () =>
        new Promise<Response>((resolve) => {
          finish = resolve;
        }),
    );
    const client = createObservatoryFeedbackClient({ apiBaseUrl: "", fetcher, projectSlug: "site" });
    const pending = client.getProjectConfig({ signal: controller.signal, timeoutMs: 0 });
    const reason = new Error("left the board");
    controller.abort(reason);
    await assert.rejects(pending, (error) => error === reason);
    let discarded = false;
    assert.ok(finish);
    finish(
      new Response(
        new ReadableStream({
          cancel() {
            discarded = true;
          },
        }),
      ),
    );
    await Promise.resolve();
    assert.equal(discarded, true);
    assert.equal(requests.length, 1);
  });

  it("decodes a split UTF-8 character and validates timeout bounds", async () => {
    const config = { apiBaseUrl: "", projectSlug: "site" };
    const bytes = new TextEncoder().encode(JSON.stringify({ data: { items: [{ ...IDEA, title: "Español" }] } }));
    const split = bytes.indexOf(0xc3) + 1;
    assert.ok(split > 0);
    const { fetcher, requests } = recordingFetcher(
      () =>
        new Response(
          new ReadableStream({
            start(controller) {
              controller.enqueue(bytes.slice(0, split));
              controller.enqueue(bytes.slice(split));
              controller.close();
            },
          }),
        ),
    );
    const client = createObservatoryFeedbackClient({ ...config, fetcher });
    for (const timeoutMs of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, 2_147_483_648]) {
      assert.throws(() => createObservatoryFeedbackClient({ ...config, timeoutMs }), RangeError);
    }
    await assert.rejects(client.getProjectConfig({ timeoutMs: -1 }), RangeError);
    assert.equal(requests.length, 0);
    assert.equal((await client.listPublicIdeas({ timeoutMs: 0 }))[0]?.title, "Español");
  });

  it("reports the actual status when a server accepts feedback without a usable receipt", async () => {
    const { fetcher, requests } = recordingFetcher(() =>
      Response.json({ data: { item: { id: " " } } }, { status: 202 }),
    );
    const client = createObservatoryFeedbackClient({ apiBaseUrl: "", fetcher, projectSlug: "site" });
    await rejectsWithCode(
      client.submitFeedback({ ...IDEA, type: "idea" }, { timeoutMs: 5000 }),
      "INVALID_RESPONSE",
      202,
    );
    assert.equal(requests.length, 1);
  });

  it("does not touch voter storage or submit after cancellation", async () => {
    const { fetcher, requests } = recordingFetcher(() => Response.json({}));
    const voterToken = mock.fn(() => VOTER);
    const client = createObservatoryFeedbackClient({ apiBaseUrl: "", fetcher, projectSlug: "site", voterToken });
    const signal = AbortSignal.abort();
    await assert.rejects(client.listPublicIdeas({ signal }), { name: "AbortError" });
    await assert.rejects(client.toggleVote("idea", { signal }), { name: "AbortError" });
    await assert.rejects(client.submitFeedback({ ...IDEA, type: "idea" }, { signal }), { name: "AbortError" });
    assert.equal(voterToken.mock.callCount(), 0);
    assert.equal(requests.length, 0);
  });

  it("times out slow requests and honours caller AbortSignals", async () => {
    const hangingFetcher: typeof globalThis.fetch = (_input, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
      });
    const timed = createObservatoryFeedbackClient({
      apiBaseUrl: "https://example.com",
      fetcher: hangingFetcher,
      projectSlug: "doppel",
      timeoutMs: 20,
    });
    await rejectsWithCode(timed.listPublicIdeas(), "TIMEOUT", 0);

    const withoutTimeout = createObservatoryFeedbackClient({
      apiBaseUrl: "https://example.com",
      fetcher: hangingFetcher,
      projectSlug: "doppel",
      timeoutMs: 0,
    });
    const controller = new AbortController();
    const pending = withoutTimeout.getProjectConfig({ signal: controller.signal });
    controller.abort(new DOMException("User navigated away", "AbortError"));
    await assert.rejects(pending, (error: unknown) => error instanceof DOMException && error.name === "AbortError");

    let called = false;
    const preAborted = createObservatoryFeedbackClient({
      apiBaseUrl: "https://example.com",
      fetcher: () => {
        called = true;
        return Promise.resolve(Response.json({}));
      },
      projectSlug: "doppel",
    });
    await assert.rejects(preAborted.listPublicIdeas({ signal: AbortSignal.abort() }), { name: "AbortError" });
    assert.equal(called, false);
  });
});

describe("createLocalFeedbackVitePlugin", () => {
  let server: Server;
  let origin: string;

  before(async () => {
    const plugin = createLocalFeedbackVitePlugin({
      displayName: "Coolstead",
      locales: ["en", "es"],
      projectSlug: "coolstead",
      seedItems: [
        { ...IDEA, id: "older", voteCount: 2 },
        { ...IDEA, createdAt: "2026-12-19T00:00:00.000Z", id: "newer", status: "under_review", voteCount: 1 },
      ],
    });
    assert.equal(plugin.apply, "serve");
    assert.equal(plugin.name, "santi-site-local-feedback:coolstead");

    const handlers: ((req: IncomingMessage, res: ServerResponse, next: (error?: unknown) => void) => void)[] = [];
    plugin.configureServer({ middlewares: { use: (handler) => handlers.push(handler) } });
    server = createServer((request, response) => {
      const handler = handlers[0];
      assert.ok(handler);
      handler(request, response, () => {
        response.writeHead(418);
        response.end("next");
      });
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    assert.ok(address && typeof address === "object");
    origin = `http://127.0.0.1:${address.port}`;
  });

  after(async () => {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it("serves the Observatory contract end to end for the typed client", async () => {
    const client = createObservatoryFeedbackClient({ apiBaseUrl: origin, projectSlug: "coolstead", voterToken: VOTER });

    assert.deepEqual(await client.getProjectConfig(), {
      displayName: "Coolstead",
      locales: ["en", "es"],
      slug: "coolstead",
      turnstileEnabled: false,
      turnstileSiteKey: null,
    });

    assert.deepEqual(
      (await client.listPublicIdeas()).map((item) => item.id),
      ["older", "newer"],
    );
    assert.deepEqual(
      (await client.listPublicIdeas({ sort: "new" })).map((item) => item.id),
      ["newer", "older"],
    );
    assert.deepEqual(
      (await client.listPublicIdeas({ status: "under_review" })).map((item) => item.id),
      ["newer"],
    );

    assert.deepEqual(await client.toggleVote("newer"), { hasVoted: true, voteCount: 2 });
    const afterVote = await client.listPublicIdeas({ sort: "new" });
    assert.equal(afterVote[0]?.hasVoted, true);
    const other = createObservatoryFeedbackClient({
      apiBaseUrl: origin,
      projectSlug: "coolstead",
      voterToken: `${VOTER}-other`,
    });
    const [sameIdea] = await other.listPublicIdeas({ status: "under_review" });
    assert.equal(sameIdea?.hasVoted, false);
    assert.equal(sameIdea?.voteCount, 2);
    assert.deepEqual(await client.toggleVote("newer"), { hasVoted: false, voteCount: 1 });
    await rejectsWithCode(client.toggleVote("missing"), "FEEDBACK_NOT_FOUND", 404);

    const submitted = await client.submitFeedback({
      description: "Let me export the roadmap as CSV please.",
      locale: "es",
      title: "CSV export",
      type: "idea",
    });
    assert.equal(submitted.isPrivate, false);
    assert.equal(submitted.moderationStatus, "pending");
    assert.equal((await client.listPublicIdeas()).length, 2, "pending ideas are not listed publicly");

    await rejectsWithCode(
      client.submitFeedback({
        description: "Let me export the roadmap as CSV please.",
        locale: "fr",
        title: "CSV export",
        type: "idea",
      }),
      "INVALID_LOCALE",
      400,
    );
  });

  it("keeps bug reports and messages off the public board", async () => {
    const client = createObservatoryFeedbackClient({ apiBaseUrl: origin, projectSlug: "coolstead" });
    const publicIdeas = await client.listPublicIdeas();
    for (const type of ["bug", "message"] as const) {
      const receipt = await client.submitFeedback({
        description: "I need help exporting data from the dashboard.",
        email: "person@example.com",
        locale: "en",
        title: "Export issue",
        type,
      });
      assert.equal(receipt.isPrivate, true);
      assert.equal(receipt.moderationStatus, "pending");
    }
    assert.deepEqual(await client.listPublicIdeas(), publicIdeas);
  });

  it("rejects invalid bodies, missing voters, and leaves other routes to the next middleware", async () => {
    const items = `${origin}/api/feedback/projects/coolstead/items`;
    const invalidJson = await fetch(items, { body: "{nope", method: "POST" });
    assert.equal(invalidJson.status, 400);
    assert.deepEqual(await invalidJson.json(), {
      error: { code: "INVALID_FEEDBACK", message: "The feedback submission is invalid." },
    });

    const tooLarge = await fetch(items, { body: JSON.stringify({ title: "x".repeat(40_000) }), method: "POST" });
    assert.equal(tooLarge.status, 413);

    const honeypot = await fetch(items, {
      body: JSON.stringify({
        description: "Totally legitimate feedback text here.",
        locale: "en",
        title: "Legit idea",
        type: "idea",
        website: "https://spam.example",
      }),
      method: "POST",
    });
    assert.equal(honeypot.status, 400);

    const noVoter = await fetch(`${items}/older/vote`, { method: "POST" });
    assert.equal(noVoter.status, 400);
    assert.equal(((await noVoter.json()) as { error: { code: string } }).error.code, "INVALID_VOTER");

    const otherProject = await fetch(`${origin}/api/feedback/projects/doppel/items`);
    assert.equal(otherProject.status, 418);
    const prefixLookalike = await fetch(`${origin}/api/feedback/projects/coolstead-evil/items`);
    assert.equal(prefixLookalike.status, 418);
    const unknown = await fetch(`${items}/older`, { method: "DELETE" });
    assert.equal(unknown.status, 404);
  });
});
