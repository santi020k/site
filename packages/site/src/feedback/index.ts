// Mirrors the public Observatory feedback contract in `observatory/apps/api/src/routes/feedback.ts`
// and `@santi020k/observatory-api-types`.

export type FeedbackType = "bug" | "idea" | "message";
/** Alias of {@link FeedbackType}, kept for compatibility with the 0.1.0 type name. */
export type FeedbackCategory = FeedbackType;
export type FeedbackStatus = "closed" | "in_progress" | "inbox" | "planned" | "shipped" | "under_review";
export type FeedbackModerationStatus = "approved" | "pending" | "rejected";

export interface PublicFeedbackItem {
  createdAt: string;
  description: string;
  hasVoted: boolean;
  id: string;
  locale: string;
  status: FeedbackStatus;
  title: string;
  updatedAt: string;
  voteCount: number;
}

export interface FeedbackProjectConfig {
  displayName: string;
  locales: string[];
  slug: string;
  turnstileEnabled: boolean;
  turnstileSiteKey: string | null;
}

export interface SubmitFeedbackInput {
  description: string;
  email?: string;
  locale: string;
  title: string;
  /** Cloudflare Turnstile response token. Sent in the JSON body, never logged. */
  turnstileToken?: string;
  type: FeedbackType;
  /** Honeypot form field. Observatory rejects submissions where it is not empty. */
  website?: string;
}

export interface SubmitFeedbackResult {
  id: string;
  /** Bugs and messages stay private; only ideas can become public after moderation. */
  isPrivate: boolean;
  moderationStatus: FeedbackModerationStatus;
}

export interface ToggleVoteResult {
  hasVoted: boolean;
  voteCount: number;
}

export interface FeedbackRequestOptions {
  /** Override the maximum number of response bytes for this call, including error responses. */
  maxResponseBytes?: number;
  signal?: AbortSignal;
  /** Override the client timeout for this call, including the response body. Zero disables it. */
  timeoutMs?: number;
}

export interface ListPublicIdeasOptions extends FeedbackRequestOptions {
  sort?: "new" | "top";
  status?: FeedbackStatus;
}

export interface FeedbackClientOptions {
  /** Observatory origin, e.g. `https://observatory.example.com`. Use `""` for same-origin `/api/feedback` routes. */
  apiBaseUrl: string;
  fetcher?: typeof globalThis.fetch;
  /** Optional byte limit for the decoded response stream before JSON parsing. */
  maxResponseBytes?: number;
  projectSlug: string;
  /** Abort requests that take longer than this many milliseconds. Defaults to 10000; `0` disables the timeout. */
  timeoutMs?: number;
  /**
   * Stable anonymous voter identifier (16-200 visible ASCII characters) sent as `X-Feedback-Voter`.
   * Required by `toggleVote`; optional for `listPublicIdeas`, where it fills `hasVoted`.
   */
  voterToken?: string | (() => string | null | undefined);
}

export interface ObservatoryFeedbackClient {
  getProjectConfig: (options?: FeedbackRequestOptions) => Promise<FeedbackProjectConfig>;
  listPublicIdeas: (options?: ListPublicIdeasOptions) => Promise<PublicFeedbackItem[]>;
  submitFeedback: (input: SubmitFeedbackInput, options?: FeedbackRequestOptions) => Promise<SubmitFeedbackResult>;
  toggleVote: (itemId: string, options?: FeedbackRequestOptions) => Promise<ToggleVoteResult>;
}

/**
 * Error thrown by the feedback client. `code` is the Observatory error code (e.g. `CAPTCHA_FAILED`,
 * `SUBMISSION_RATE_LIMITED`) or a client code: `HTTP_ERROR`, `INVALID_FEEDBACK`, `INVALID_RESPONSE`,
 * `INVALID_VOTER`, `NETWORK_ERROR`, `RESPONSE_TOO_LARGE`, `TIMEOUT`. `status` is `0` when no HTTP response was received.
 */
export class ObservatoryFeedbackError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(message: string, details: { cause?: unknown; code: string; status?: number }) {
    super(message, details.cause === undefined ? undefined : { cause: details.cause });
    this.name = "ObservatoryFeedbackError";
    this.code = details.code;
    this.status = details.status ?? 0;
  }
}

const VALID_SLUG = /^[a-z0-9-]{2,64}$/u;
const FEEDBACK_TYPES: readonly FeedbackType[] = ["bug", "idea", "message"];
const FEEDBACK_STATUSES: readonly FeedbackStatus[] = [
  "closed",
  "in_progress",
  "inbox",
  "planned",
  "shipped",
  "under_review",
];
const MODERATION_STATUSES: readonly FeedbackModerationStatus[] = ["approved", "pending", "rejected"];
const DEFAULT_TIMEOUT_MS = 10_000;
const MIN_VOTER_TOKEN_LENGTH = 16;
const MAX_VOTER_TOKEN_LENGTH = 200;

function assertProjectSlug(slug: string): void {
  if (!VALID_SLUG.test(slug)) {
    throw new Error(`Invalid Observatory project slug: ${JSON.stringify(slug)}`);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFeedbackStatus(value: unknown): value is FeedbackStatus {
  return FEEDBACK_STATUSES.includes(value as FeedbackStatus);
}

function isValidVoterToken(token: string | undefined): token is string {
  return (
    token !== undefined &&
    token.length >= MIN_VOTER_TOKEN_LENGTH &&
    token.length <= MAX_VOTER_TOKEN_LENGTH &&
    /^[!-~]+$/u.test(token)
  );
}

/**
 * Create once per board and pass the returned function as voterToken. Storage is
 * opened only on a board read or vote. A blocked read or write keeps the same
 * anonymous token in memory for the lifetime of this provider.
 */
export function createBrowserVoterToken(
  storageKey: string,
  getStorage: () => Pick<Storage, "getItem" | "setItem"> = () => globalThis.localStorage,
): () => string {
  if (!storageKey.trim()) throw new TypeError("A voter storage key is required");
  let fallback: string | undefined;
  return () => {
    if (fallback !== undefined) return fallback;
    let created: string | undefined;
    try {
      const storage = getStorage();
      const stored = storage.getItem(storageKey)?.trim();
      if (isValidVoterToken(stored)) return stored;
      created = globalThis.crypto.randomUUID();
      storage.setItem(storageKey, created);
      return created;
    } catch {
      fallback = created ?? globalThis.crypto.randomUUID();
      return fallback;
    }
  };
}

/** Returns an error message when the submission breaks Observatory's `createFeedbackSchema` limits. */
function validateSubmission(input: {
  description?: unknown;
  locale?: unknown;
  title?: unknown;
  type?: unknown;
  website?: unknown;
}): string | undefined {
  if (!FEEDBACK_TYPES.includes(input.type as FeedbackType)) return "Feedback type must be idea, bug, or message";
  const title = typeof input.title === "string" ? input.title.trim() : "";
  if (title.length < 5 || title.length > 120) return "Feedback title must be 5-120 characters";
  const description = typeof input.description === "string" ? input.description.trim() : "";
  if (description.length < 20 || description.length > 2000) return "Feedback details must be 20-2000 characters";
  const locale = typeof input.locale === "string" ? input.locale.trim() : "";
  if (locale.length < 2 || locale.length > 12) return "Feedback locale must be 2-12 characters";
  if (input.website !== undefined && (typeof input.website !== "string" || input.website.trim() !== "")) {
    return "Feedback honeypot field must be empty";
  }
  return undefined;
}

function parseVote({ hasVoted, voteCount }: Record<string, unknown>): ToggleVoteResult | undefined {
  // Observatory's SQLite expression can return 0 or 1 when the board is reloaded.
  if (typeof hasVoted !== "boolean" && hasVoted !== 0 && hasVoted !== 1) return undefined;
  if (typeof voteCount !== "number" || !Number.isSafeInteger(voteCount) || voteCount < 0) return undefined;
  return { hasVoted: hasVoted === true || hasVoted === 1, voteCount };
}

function toPublicItem(value: unknown): PublicFeedbackItem | undefined {
  if (!isRecord(value) || typeof value.id !== "string" || typeof value.title !== "string") return undefined;
  if (!isFeedbackStatus(value.status)) return undefined;
  const vote = parseVote(value);
  if (!vote) return undefined;
  const createdAt = typeof value.createdAt === "string" ? value.createdAt : "";
  return {
    createdAt,
    description: typeof value.description === "string" ? value.description : "",
    hasVoted: vote.hasVoted,
    id: value.id,
    locale: typeof value.locale === "string" ? value.locale : "",
    status: value.status,
    title: value.title,
    updatedAt: typeof value.updatedAt === "string" ? value.updatedAt : createdAt,
    voteCount: vote.voteCount,
  };
}

function invalidResponse(what: string, status: number): ObservatoryFeedbackError {
  return new ObservatoryFeedbackError(`Observatory returned an unexpected ${what} response`, {
    code: "INVALID_RESPONSE",
    status,
  });
}

function validateTimeout(ms: number): number {
  if (!Number.isSafeInteger(ms) || ms < 0 || ms > 2_147_483_647) {
    throw new RangeError("timeoutMs must be an integer between 0 and 2147483647");
  }
  return ms;
}

function validateByteLimit(bytes: number | undefined): number | undefined {
  if (bytes !== undefined && (!Number.isSafeInteger(bytes) || bytes < 1)) {
    throw new RangeError("maxResponseBytes must be a positive safe integer");
  }
  return bytes;
}

class ResponseTooLarge extends ObservatoryFeedbackError {
  constructor(status: number) {
    super("Observatory feedback response exceeds the byte limit", { code: "RESPONSE_TOO_LARGE", status });
  }
}

// A custom fetcher can return a stream independent of the request signal.
async function readText(response: Response, signal: AbortSignal, limit: number | undefined): Promise<string> {
  if (!response.body) return "";
  const reader = response.body.getReader();
  const cancel = () => {
    void reader.cancel().catch(() => undefined);
  };
  signal.addEventListener("abort", cancel, { once: true });
  const decoder = new TextDecoder();
  let text = "";
  let bytes = 0;
  try {
    // A compressed Content-Length measures the encoded body. Count the bytes Fetch actually exposes.
    const declared = response.headers.get("Content-Length");
    if (
      limit !== undefined &&
      !response.headers.has("Content-Encoding") &&
      declared &&
      /^\d+$/u.test(declared) &&
      Number(declared) > limit
    ) {
      cancel();
      throw new ResponseTooLarge(response.status);
    }
    for (;;) {
      // biome-ignore lint/performance/noAwaitInLoops: read in order so split UTF-8 characters decode correctly.
      const chunk = await reader.read();
      signal.throwIfAborted();
      if (chunk.done) return text + decoder.decode();
      bytes += chunk.value.byteLength;
      if (limit !== undefined && bytes > limit) {
        cancel();
        throw new ResponseTooLarge(response.status);
      }
      text += decoder.decode(chunk.value, { stream: true });
    }
  } finally {
    signal.removeEventListener("abort", cancel);
    reader.releaseLock();
  }
}

export function createObservatoryFeedbackClient(options: FeedbackClientOptions): ObservatoryFeedbackClient {
  assertProjectSlug(options.projectSlug);
  const base = `${options.apiBaseUrl.replace(/\/+$/u, "")}/api/feedback/projects/${options.projectSlug}`;
  // Resolve fetch lazily so polyfills/test doubles installed later still apply.
  const fetcher = options.fetcher ?? ((input, init) => globalThis.fetch(input, init));
  const defaultTimeout = validateTimeout(options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  const defaultLimit = validateByteLimit(options.maxResponseBytes);

  const readVoterToken = (): string | undefined => {
    try {
      const raw = typeof options.voterToken === "function" ? options.voterToken() : options.voterToken;
      return raw?.trim();
    } catch {
      // A custom provider can throw when browser storage is unavailable.
      return undefined;
    }
  };

  const request = async (
    path: string,
    init: {
      body?: { turnstileToken?: string } & Record<string, unknown>;
      headers?: Record<string, string>;
      method: "GET" | "POST";
    },
    requestOptions: FeedbackRequestOptions,
  ): Promise<{ data: Record<string, unknown>; status: number }> => {
    const timeoutMs = validateTimeout(requestOptions.timeoutMs ?? defaultTimeout);
    const limit = validateByteLimit(requestOptions.maxResponseBytes ?? defaultLimit);
    const external = requestOptions.signal;
    external?.throwIfAborted();

    const controller = new AbortController();
    const forwardAbort = () => controller.abort(external?.reason);
    external?.addEventListener("abort", forwardAbort, { once: true });
    let timedOut = false;
    const timer =
      timeoutMs > 0
        ? setTimeout(() => {
            if (!controller.signal.aborted) {
              timedOut = true;
              controller.abort();
            }
          }, timeoutMs)
        : undefined;

    const headers: Record<string, string> = { Accept: "application/json", ...init.headers };
    if (init.body !== undefined) headers["Content-Type"] = "application/json";

    let status = 0;
    let ok = false;
    const { signal } = controller;
    const read = async () => {
      const response = await fetcher(`${base}${path}`, {
        ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
        credentials: "omit",
        headers,
        method: init.method,
        signal,
      });
      if (signal.aborted) {
        void response.body?.cancel().catch(() => undefined);
        signal.throwIfAborted();
      }
      status = response.status;
      ok = response.ok;
      return readText(response, signal, limit);
    };

    let rejectAbort: (reason: unknown) => void;
    const aborted = new Promise<never>((_resolve, reject) => {
      rejectAbort = reject;
    });
    const onAbort = () => rejectAbort(signal.reason);
    signal.addEventListener("abort", onAbort, { once: true });
    let text: string;
    try {
      text = await Promise.race([read(), aborted]);
    } catch (error) {
      if (timedOut) {
        throw new ObservatoryFeedbackError(`Observatory feedback request timed out after ${timeoutMs}ms`, {
          cause: error,
          code: "TIMEOUT",
          status,
        });
      }
      if (external?.aborted) throw external.reason;
      if (error instanceof ResponseTooLarge) throw error;
      throw new ObservatoryFeedbackError(
        status
          ? "Observatory feedback response could not be read"
          : "Observatory feedback request failed before a response was received",
        {
          cause: error,
          code: "NETWORK_ERROR",
          status,
        },
      );
    } finally {
      signal.removeEventListener("abort", onAbort);
      clearTimeout(timer);
      external?.removeEventListener("abort", forwardAbort);
    }

    let body: unknown = null;
    if (text.trim() !== "") {
      try {
        body = JSON.parse(text);
      } catch {
        // JSON parsers can include part of the received body in the SyntaxError.
        body = undefined;
      }
    }
    if (ok && body === undefined) throw invalidResponse("non-JSON", status);
    if (!ok) {
      const apiError = isRecord(body) && isRecord(body.error) ? body.error : undefined;
      const token = init.headers?.["X-Feedback-Voter"] ?? init.body?.turnstileToken;
      const safeText = (value: unknown): value is string =>
        typeof value === "string" && !(token && value.includes(token));
      const code = safeText(apiError?.code) ? apiError.code : "HTTP_ERROR";
      const message = safeText(apiError?.message)
        ? apiError.message
        : `Observatory feedback request failed with status ${status}`;
      throw new ObservatoryFeedbackError(message, { code, status });
    }

    if (!isRecord(body) || !isRecord(body.data)) throw invalidResponse("JSON", status);
    return { data: body.data, status };
  };

  return {
    getProjectConfig: async (requestOptions = {}) => {
      const { data, status } = await request("/config", { method: "GET" }, requestOptions);
      const project = data.project;
      if (
        !isRecord(project) ||
        project.slug !== options.projectSlug ||
        typeof project.turnstileEnabled !== "boolean" ||
        (project.turnstileSiteKey != null && typeof project.turnstileSiteKey !== "string") ||
        (project.turnstileEnabled && !project.turnstileSiteKey?.trim())
      ) {
        throw invalidResponse("config", status);
      }
      return {
        displayName: typeof project.displayName === "string" ? project.displayName : project.slug,
        locales: Array.isArray(project.locales)
          ? project.locales.filter((locale): locale is string => typeof locale === "string")
          : [],
        slug: project.slug,
        turnstileEnabled: project.turnstileEnabled,
        turnstileSiteKey: typeof project.turnstileSiteKey === "string" ? project.turnstileSiteKey : null,
      };
    },
    listPublicIdeas: async (query = {}) => {
      query.signal?.throwIfAborted();
      const params = new URLSearchParams();
      if (query.sort) params.set("sort", query.sort);
      if (query.status) params.set("status", query.status);
      const suffix = params.size > 0 ? `?${params.toString()}` : "";
      const voterToken = readVoterToken();
      const { data, status } = await request(
        `/items${suffix}`,
        {
          headers: isValidVoterToken(voterToken) ? { "X-Feedback-Voter": voterToken } : {},
          method: "GET",
        },
        query,
      );
      if (!Array.isArray(data.items)) throw invalidResponse("items", status);
      return data.items.map(toPublicItem).filter((item): item is PublicFeedbackItem => item !== undefined);
    },
    submitFeedback: async (input, requestOptions = {}) => {
      requestOptions.signal?.throwIfAborted();
      const problem = validateSubmission(input);
      if (problem) throw new ObservatoryFeedbackError(problem, { code: "INVALID_FEEDBACK" });
      const email = input.email?.trim();
      const { data, status } = await request(
        "/items",
        {
          body: {
            description: input.description.trim(),
            ...(email ? { email } : {}),
            locale: input.locale.trim(),
            source: "website",
            title: input.title.trim(),
            ...(input.turnstileToken ? { turnstileToken: input.turnstileToken } : {}),
            type: input.type,
            ...(input.website === undefined ? {} : { website: input.website }),
          },
          method: "POST",
        },
        requestOptions,
      );
      const item = data.item;
      if (!isRecord(item) || typeof item.id !== "string" || !item.id.trim())
        throw invalidResponse("submission", status);
      return {
        id: item.id,
        isPrivate: typeof item.isPrivate === "boolean" ? item.isPrivate : input.type !== "idea",
        moderationStatus: MODERATION_STATUSES.includes(item.moderationStatus as FeedbackModerationStatus)
          ? (item.moderationStatus as FeedbackModerationStatus)
          : "pending",
      };
    },
    toggleVote: async (itemId, requestOptions = {}) => {
      requestOptions.signal?.throwIfAborted();
      if (itemId.trim() === "") {
        throw new ObservatoryFeedbackError("A feedback item id is required to vote", { code: "FEEDBACK_NOT_FOUND" });
      }
      const voterToken = readVoterToken();
      if (!isValidVoterToken(voterToken)) {
        throw new ObservatoryFeedbackError(
          `Voting requires a voterToken of ${MIN_VOTER_TOKEN_LENGTH}-${MAX_VOTER_TOKEN_LENGTH} characters`,
          { code: "INVALID_VOTER" },
        );
      }
      const { data, status } = await request(
        `/items/${encodeURIComponent(itemId)}/vote`,
        {
          headers: { "X-Feedback-Voter": voterToken },
          method: "POST",
        },
        requestOptions,
      );
      const vote = parseVote(data);
      if (!vote) throw invalidResponse("vote", status);
      return vote;
    },
  };
}

/** Seed data for the local mock. `hasVoted` is computed per `X-Feedback-Voter`, so it is ignored when present. */
export type LocalFeedbackSeedItem = Omit<PublicFeedbackItem, "hasVoted" | "updatedAt"> & {
  hasVoted?: boolean;
  updatedAt?: string;
};

export interface LocalFeedbackPluginOptions {
  /** Display name returned by the mock `/config` route. Defaults to the project slug. */
  displayName?: string;
  /** Locales accepted by the mock, mirroring the Observatory project catalog. Defaults to `["en"]`. */
  locales?: readonly string[];
  projectSlug: string;
  /** Approved public ideas returned by the mock `GET /items` route. */
  seedItems?: readonly LocalFeedbackSeedItem[];
}

type NextFunction = (error?: unknown) => void;

// Keep the public browser entry usable in projects without @types/node.
// The dev middleware needs only this subset of the Node HTTP interfaces.
interface MiddlewareRequest {
  headers: Record<string, string | string[] | undefined>;
  method?: string | undefined;
  url?: string | undefined;
  on(event: "data", listener: (chunk: Uint8Array | string) => void): unknown;
  on(event: "end", listener: () => void): unknown;
  on(event: "error", listener: (error: Error) => void): unknown;
}

interface MiddlewareResponse {
  headersSent: boolean;
  writeHead(status: number, headers: Record<string, string>): unknown;
  end(body: string): unknown;
  destroy(): unknown;
}

interface ViteServerLike {
  middlewares: {
    use: (handler: (req: MiddlewareRequest, res: MiddlewareResponse, next: NextFunction) => void) => unknown;
  };
}

export interface LocalFeedbackVitePlugin {
  /** Vite only applies the plugin to the dev server, never to `vite build`. */
  apply: "serve";
  configureServer: (server: ViteServerLike) => void;
  name: string;
}

const MAX_BODY_BYTES = 32_768;

class BodyTooLargeError extends Error {}

// Drains the whole body (instead of destroying the socket) so oversized requests still receive a 413 reply.
function readJsonBody(request: MiddlewareRequest): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Uint8Array[] = [];
    let size = 0;
    let tooLarge = false;
    request.on("data", (chunk: Uint8Array | string) => {
      if (tooLarge) return;
      const buffer = typeof chunk === "string" ? Buffer.from(chunk) : chunk;
      size += buffer.length;
      if (size > MAX_BODY_BYTES) {
        tooLarge = true;
        chunks.length = 0;
        return;
      }
      chunks.push(buffer);
    });
    request.on("end", () => {
      if (tooLarge) {
        reject(new BodyTooLargeError("Feedback body is too large"));
        return;
      }
      try {
        const text = Buffer.concat(chunks).toString("utf8");
        resolve(text.trim() === "" ? null : JSON.parse(text));
      } catch (error) {
        reject(error instanceof Error ? error : new Error("Invalid JSON body"));
      }
    });
    request.on("error", reject);
  });
}

/**
 * In-memory Vite dev middleware that mirrors Observatory's public `/api/feedback/projects/:slug/*` routes,
 * so product sites can develop feedback boards without a running Observatory API. Submissions are held
 * in memory as pending moderation and are not listed publicly, matching production behavior.
 */
export function createLocalFeedbackVitePlugin(options: LocalFeedbackPluginOptions): LocalFeedbackVitePlugin {
  assertProjectSlug(options.projectSlug);
  const locales = options.locales && options.locales.length > 0 ? [...options.locales] : ["en"];
  const items = (options.seedItems ?? []).map((item) => ({
    createdAt: item.createdAt,
    description: item.description,
    id: item.id,
    locale: item.locale,
    status: item.status,
    title: item.title,
    updatedAt: item.updatedAt ?? item.createdAt,
    voteCount: item.voteCount,
  }));
  const votes = new Map<string, Set<string>>();
  const submissions: { id: string; type: FeedbackType }[] = [];
  const prefix = `/api/feedback/projects/${options.projectSlug}`;

  const handle = async (
    request: MiddlewareRequest,
    response: MiddlewareResponse,
    next: NextFunction,
  ): Promise<void> => {
    const pathname = (request.url ?? "/").split("?")[0] ?? "/";
    if (pathname !== prefix && !pathname.startsWith(`${prefix}/`)) {
      next();
      return;
    }
    const query = new URLSearchParams((request.url ?? "").split("?")[1] ?? "");
    const route = pathname.slice(prefix.length);
    const method = request.method ?? "GET";

    const sendJson = (status: number, body: unknown) => {
      response.writeHead(status, {
        "Cache-Control": "no-store",
        "Content-Type": "application/json; charset=utf-8",
      });
      response.end(JSON.stringify(body));
    };
    const sendError = (status: number, code: string, message: string) => sendJson(status, { error: { code, message } });
    const voterHeader = request.headers["x-feedback-voter"];
    const voter = (Array.isArray(voterHeader) ? voterHeader[0] : voterHeader)?.trim();

    if (method === "GET" && route === "/config") {
      sendJson(200, {
        data: {
          project: {
            displayName: options.displayName ?? options.projectSlug,
            locales,
            slug: options.projectSlug,
            turnstileEnabled: false,
            turnstileSiteKey: null,
          },
        },
      });
      return;
    }

    if (method === "GET" && route === "/items") {
      const status = query.get("status");
      const sorted = items
        .filter((item) => !isFeedbackStatus(status) || item.status === status)
        .sort((left, right) =>
          query.get("sort") === "new"
            ? right.createdAt.localeCompare(left.createdAt)
            : right.voteCount - left.voteCount || right.createdAt.localeCompare(left.createdAt),
        );
      sendJson(200, {
        data: {
          items: sorted.map((item) => ({
            ...item,
            hasVoted: voter ? (votes.get(item.id)?.has(voter) ?? false) : false,
          })),
        },
      });
      return;
    }

    if (method === "POST" && route === "/items") {
      let body: unknown;
      try {
        body = await readJsonBody(request);
      } catch (error) {
        if (error instanceof BodyTooLargeError) {
          sendError(413, "PAYLOAD_TOO_LARGE", "The feedback submission is too large.");
          return;
        }
        sendError(400, "INVALID_FEEDBACK", "The feedback submission is invalid.");
        return;
      }
      if (!isRecord(body) || validateSubmission(body)) {
        sendError(400, "INVALID_FEEDBACK", "The feedback submission is invalid.");
        return;
      }
      if (!locales.includes(String(body.locale).trim())) {
        sendError(400, "INVALID_LOCALE", "The selected language is not supported.");
        return;
      }
      const type = body.type as FeedbackType;
      const id = `local-${submissions.length + 1}`;
      submissions.push({ id, type });
      sendJson(201, { data: { item: { id, isPrivate: type !== "idea", moderationStatus: "pending" } } });
      return;
    }

    const voteMatch = /^\/items\/([^/]+)\/vote$/u.exec(route);
    if (method === "POST" && voteMatch?.[1]) {
      if (!isValidVoterToken(voter)) {
        sendError(400, "INVALID_VOTER", "A stable voter identifier is required.");
        return;
      }
      let itemId: string;
      try {
        itemId = decodeURIComponent(voteMatch[1]);
      } catch {
        sendError(404, "FEEDBACK_NOT_FOUND", "The public idea was not found.");
        return;
      }
      const item = items.find((candidate) => candidate.id === itemId);
      if (!item) {
        sendError(404, "FEEDBACK_NOT_FOUND", "The public idea was not found.");
        return;
      }
      const voters = votes.get(itemId) ?? new Set<string>();
      votes.set(itemId, voters);
      const hasVoted = !voters.has(voter);
      if (hasVoted) {
        voters.add(voter);
        item.voteCount += 1;
      } else {
        voters.delete(voter);
        item.voteCount = Math.max(0, item.voteCount - 1);
      }
      item.updatedAt = new Date().toISOString();
      sendJson(200, { data: { hasVoted, voteCount: item.voteCount } });
      return;
    }

    sendError(404, "NOT_FOUND", "Unknown local feedback route.");
  };

  return {
    apply: "serve",
    configureServer: (server) => {
      server.middlewares.use((request, response, next) => {
        handle(request, response, next).catch((error: unknown) => {
          if (response.headersSent) {
            response.destroy();
            return;
          }
          next(error);
        });
      });
    },
    name: `santi-site-local-feedback:${options.projectSlug}`,
  };
}
