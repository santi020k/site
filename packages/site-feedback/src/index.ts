import type { IncomingMessage, ServerResponse } from "node:http";

export type FeedbackCategory = "bug" | "idea" | "message";
export type FeedbackStatus = "in_progress" | "planned" | "shipped" | "under_review";

export interface PublicFeedbackItem {
  category: FeedbackCategory;
  createdAt: string;
  details: string;
  id: string;
  locale: string;
  status: FeedbackStatus;
  title: string;
  voted?: boolean;
  votes: number;
}

export interface SubmitFeedbackInput {
  category: FeedbackCategory;
  details: string;
  email?: string;
  locale: string;
  title: string;
  turnstileToken?: string;
}

export interface FeedbackClientOptions {
  apiBaseUrl: string;
  fetcher?: typeof globalThis.fetch;
  projectSlug: string;
}

export interface ObservatoryFeedbackClient {
  listPublicIdeas: (options?: { locale?: string; sort?: "newest" | "votes" }) => Promise<PublicFeedbackItem[]>;
  submitFeedback: (input: SubmitFeedbackInput) => Promise<{ id: string; moderated: boolean }>;
  toggleVote: (itemId: string, turnstileToken?: string) => Promise<{ voted: boolean; votes: number }>;
}

const VALID_SLUG = /^[a-z0-9-]{2,64}$/u;

export function createObservatoryFeedbackClient(options: FeedbackClientOptions): ObservatoryFeedbackClient {
  if (!VALID_SLUG.test(options.projectSlug)) {
    throw new Error(`Invalid Observatory project slug: ${options.projectSlug}`);
  }
  const base = options.apiBaseUrl.replace(/\/+$/u, "");
  const fetcher = options.fetcher ?? globalThis.fetch;

  return {
    listPublicIdeas: async (query = {}) => {
      const params = new URLSearchParams();
      if (query.locale) params.set("locale", query.locale);
      if (query.sort) params.set("sort", query.sort);
      const suffix = params.size > 0 ? `?${params.toString()}` : "";
      const response = await fetcher(`${base}/api/feedback/${options.projectSlug}/items${suffix}`, {
        headers: { Accept: "application/json" },
      });
      if (!response.ok) {
        throw new Error(`Observatory feedback list failed with status ${response.status}`);
      }
      const data = (await response.json()) as { items?: PublicFeedbackItem[] };
      return Array.isArray(data.items) ? data.items : [];
    },
    submitFeedback: async (input) => {
      if (input.title.trim().length < 3 || input.details.trim().length < 5) {
        throw new Error("Feedback title and details are too short");
      }
      const headers: Record<string, string> = {
        Accept: "application/json",
        "Content-Type": "application/json",
      };
      if (input.turnstileToken) {
        headers["CF-Turnstile-Response"] = input.turnstileToken;
      }
      const response = await fetcher(`${base}/api/feedback/${options.projectSlug}/items`, {
        body: JSON.stringify({
          category: input.category,
          details: input.details.trim(),
          ...(input.email ? { email: input.email.trim() } : {}),
          locale: input.locale,
          title: input.title.trim(),
        }),
        headers,
        method: "POST",
      });
      if (!response.ok) {
        throw new Error(`Observatory feedback submission failed with status ${response.status}`);
      }
      return (await response.json()) as { id: string; moderated: boolean };
    },
    toggleVote: async (itemId, turnstileToken) => {
      const headers: Record<string, string> = { Accept: "application/json" };
      if (turnstileToken) {
        headers["CF-Turnstile-Response"] = turnstileToken;
      }
      const response = await fetcher(
        `${base}/api/feedback/${options.projectSlug}/items/${encodeURIComponent(itemId)}/vote`,
        { headers, method: "POST" },
      );
      if (!response.ok) {
        throw new Error(`Observatory feedback vote failed with status ${response.status}`);
      }
      return (await response.json()) as { voted: boolean; votes: number };
    },
  };
}

export interface LocalFeedbackPluginOptions {
  projectSlug: string;
  seedItems?: readonly PublicFeedbackItem[];
}

interface ViteServerLike {
  middlewares: {
    use: (handler: (req: IncomingMessage, res: ServerResponse, next: () => void) => void) => void;
  };
}

export interface LocalFeedbackVitePlugin {
  configureServer: (server: ViteServerLike) => void;
  name: string;
}

function readJsonBody(request: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) => chunks.push(chunk));
    request.on("end", () => {
      try {
        const text = Buffer.concat(chunks).toString("utf8");
        resolve(text ? (JSON.parse(text) as Record<string, unknown>) : {});
      } catch (error) {
        reject(error);
      }
    });
    request.on("error", reject);
  });
}

export function createLocalFeedbackVitePlugin(options: LocalFeedbackPluginOptions): LocalFeedbackVitePlugin {
  if (!VALID_SLUG.test(options.projectSlug)) {
    throw new Error(`Invalid Observatory project slug: ${options.projectSlug}`);
  }
  const items: PublicFeedbackItem[] = (options.seedItems ?? []).map((item) => ({ ...item }));
  const votedIds = new Set<string>();
  const prefix = `/api/feedback/${options.projectSlug}/items`;

  return {
    configureServer: (server) => {
      server.middlewares.use((request, response, next) => {
        const url = new URL(request.url ?? "/", "http://127.0.0.1");
        if (!url.pathname.startsWith(prefix)) {
          next();
          return;
        }

        const sendJson = (status: number, body: unknown) => {
          response.writeHead(status, {
            "Cache-Control": "no-store",
            "Content-Type": "application/json; charset=utf-8",
          });
          response.end(JSON.stringify(body));
        };

        if (request.method === "GET" && url.pathname === prefix) {
          const publicItems = items.map((item) => ({ ...item, voted: votedIds.has(item.id) }));
          sendJson(200, { items: publicItems });
          return;
        }

        if (request.method === "POST" && url.pathname === prefix) {
          void readJsonBody(request)
            .then((body) => {
              const id = `local_${items.length + 1}`;
              const category = body.category === "bug" || body.category === "message" ? body.category : "idea";
              if (category === "idea") {
                items.unshift({
                  category,
                  createdAt: new Date().toISOString(),
                  details: String(body.details ?? ""),
                  id,
                  locale: String(body.locale ?? "en"),
                  status: "under_review",
                  title: String(body.title ?? "Untitled idea"),
                  votes: 1,
                });
                votedIds.add(id);
              }
              sendJson(201, { id, moderated: category !== "idea" });
            })
            .catch(() => sendJson(400, { error: "invalid_json" }));
          return;
        }

        const voteMatch = new RegExp(`^${prefix}/([^/]+)/vote$`, "u").exec(url.pathname);
        if (request.method === "POST" && voteMatch?.[1]) {
          const targetId = decodeURIComponent(voteMatch[1]);
          const found = items.find((item) => item.id === targetId);
          if (!found) {
            sendJson(404, { error: "not_found" });
            return;
          }
          if (votedIds.has(targetId)) {
            votedIds.delete(targetId);
            found.votes = Math.max(0, found.votes - 1);
            sendJson(200, { voted: false, votes: found.votes });
          } else {
            votedIds.add(targetId);
            found.votes += 1;
            sendJson(200, { voted: true, votes: found.votes });
          }
          return;
        }

        next();
      });
    },
    name: `santi-site-local-feedback:${options.projectSlug}`,
  };
}
