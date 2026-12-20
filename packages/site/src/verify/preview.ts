import { createReadStream } from "node:fs";
import { readFile, realpath, stat } from "node:fs/promises";
import { createServer, type Server, type ServerResponse } from "node:http";
import path from "node:path";
import { type ParsedHeadersFile, parseHeadersFile, resolveHeaders } from "./headers.js";

export interface StaticPreviewServerOptions {
  /**
   * Apply `rootDir/_headers` to file responses (pages, assets, and the 404 page) the way Cloudflare Workers static
   * assets do, so tests run under the production Content-Security-Policy and cache headers. Default: true.
   */
  headersFile?: boolean;
}

/** Host configuration files Cloudflare reads but never serves. */
const HIDDEN_FILES = new Set(["_headers", "_redirects", "_routes.json"]);

const CONTENT_TYPES = new Map<string, string>([
  [".avif", "image/avif"],
  [".css", "text/css; charset=utf-8"],
  [".gif", "image/gif"],
  [".htm", "text/html; charset=utf-8"],
  [".html", "text/html; charset=utf-8"],
  [".ico", "image/x-icon"],
  [".jpeg", "image/jpeg"],
  [".jpg", "image/jpeg"],
  [".js", "text/javascript; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".map", "application/json; charset=utf-8"],
  [".md", "text/markdown; charset=utf-8"],
  [".mjs", "text/javascript; charset=utf-8"],
  [".mp4", "video/mp4"],
  [".otf", "font/otf"],
  [".pdf", "application/pdf"],
  [".png", "image/png"],
  [".svg", "image/svg+xml"],
  [".ttf", "font/ttf"],
  [".txt", "text/plain; charset=utf-8"],
  [".wasm", "application/wasm"],
  [".webm", "video/webm"],
  [".webmanifest", "application/manifest+json; charset=utf-8"],
  [".webp", "image/webp"],
  [".woff", "font/woff"],
  [".woff2", "font/woff2"],
  [".xml", "application/xml; charset=utf-8"],
]);

function isInside(root: string, target: string): boolean {
  const relative = path.relative(root, target);
  return relative === "" || (relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative));
}

/** Resolves the first candidate that is a regular file inside `root`, following symlinks only within `root`. */
async function resolveExistingFile(root: string, candidates: readonly string[]): Promise<string | null> {
  const realRoot = await realpath(root).catch(() => null);
  if (!realRoot) return null;
  for (const candidate of candidates) {
    const target = path.resolve(root, candidate);
    if (!isInside(root, target)) continue;
    const realTarget = await realpath(target).catch(() => null);
    if (!realTarget || !isInside(realRoot, realTarget)) continue;
    const info = await stat(realTarget).catch(() => null);
    if (info?.isFile()) {
      return realTarget;
    }
  }
  return null;
}

function sendText(response: ServerResponse, status: number, body: string, headers: Record<string, string> = {}): void {
  response.writeHead(status, {
    "Cache-Control": "no-store",
    "Content-Type": "text/plain; charset=utf-8",
    "X-Content-Type-Options": "nosniff",
    ...headers,
  });
  response.end(body);
}

function requestUrl(rawUrl: string): URL {
  // Parse origin-form targets by concatenation so `//host/path` is not read as a protocol-relative URL.
  return rawUrl.startsWith("/") ? new URL(`http://127.0.0.1${rawUrl}`) : new URL(rawUrl, "http://127.0.0.1");
}

/**
 * Static file server for built `dist/` folders (Playwright, artifact checks). Mirrors Cloudflare's
 * `auto-trailing-slash` asset handling: serves `index.html` for `/dir/`, redirects `/dir` to `/dir/` (307) so relative
 * URLs resolve as in production, serves `name.html` for `/name`, and `404.html` with status 404 for anything missing.
 * Like Cloudflare, it applies `_headers` and never serves `_headers`, `_redirects`, or `_routes.json`.
 * Requests can never read outside `rootDir`: decoded `..` segments, absolute paths, NUL bytes,
 * sibling prefixes such as `/dist-evil`, and symlinks pointing outside the root are all rejected.
 */
export function createStaticPreviewServer(rootDir: string, options: StaticPreviewServerOptions = {}): Server {
  const resolvedRoot = path.resolve(rootDir);
  const headersPath = path.join(resolvedRoot, "_headers");
  // Parsed again only when the file changes, so a rebuild under a running preview takes effect.
  let headersCache: { file: ParsedHeadersFile; mtimeMs: number } | undefined;
  const loadHeadersFile = async (): Promise<ParsedHeadersFile | undefined> => {
    if (options.headersFile === false) return undefined;
    const details = await stat(headersPath).catch(() => undefined);
    if (!details?.isFile()) return undefined;
    if (headersCache?.mtimeMs !== details.mtimeMs) {
      headersCache = { file: parseHeadersFile(await readFile(headersPath, "utf8")), mtimeMs: details.mtimeMs };
    }
    return headersCache.file;
  };

  return createServer((request, response) => {
    const handle = async () => {
      if (request.method !== "GET" && request.method !== "HEAD") {
        sendText(response, 405, "Method not allowed", { Allow: "GET, HEAD" });
        return;
      }

      let url: URL;
      let pathname: string;
      try {
        url = requestUrl(request.url ?? "/");
        pathname = decodeURIComponent(url.pathname);
      } catch {
        sendText(response, 400, "Bad request");
        return;
      }
      if (pathname.includes("\0")) {
        sendText(response, 400, "Bad request");
        return;
      }

      const relative = pathname.replace(/^[/\\]+/u, "");
      // Case-insensitive, because macOS and Windows file systems would otherwise serve `/_HEADERS`.
      const hidden = HIDDEN_FILES.has(relative.replace(/[/\\]+$/u, "").toLowerCase());
      let candidates: string[];
      let directoryIndex: string | undefined;
      if (relative === "") {
        candidates = ["index.html"];
      } else if (/[/\\]$/u.test(relative)) {
        candidates = [path.join(relative, "index.html")];
      } else {
        candidates = [relative, `${relative}.html`];
        directoryIndex = path.join(relative, "index.html");
      }

      const matchedFile = hidden ? null : await resolveExistingFile(resolvedRoot, candidates);
      if (!matchedFile && directoryIndex && (await resolveExistingFile(resolvedRoot, [directoryIndex]))) {
        // Collapse leading slashes so `//host/dir` can never become a protocol-relative (open) redirect.
        const location = `/${url.pathname.replace(/^[/\\]+/u, "")}/${url.search}`;
        response.writeHead(307, { "Cache-Control": "no-store", Location: location });
        response.end();
        return;
      }
      const targetFile = matchedFile ?? (await resolveExistingFile(resolvedRoot, ["404.html"]));

      if (!targetFile) {
        sendText(response, 404, "Not found");
        return;
      }

      const defaults = {
        "Cache-Control": "no-store",
        "Content-Type": CONTENT_TYPES.get(path.extname(targetFile).toLowerCase()) ?? "application/octet-stream",
        "X-Content-Type-Options": "nosniff",
      };
      const rules = await loadHeadersFile();
      response.writeHead(
        matchedFile ? 200 : 404,
        rules ? Object.fromEntries(resolveHeaders(rules, url.pathname, defaults)) : defaults,
      );
      if (request.method === "HEAD") {
        response.end();
        return;
      }

      createReadStream(targetFile)
        .on("error", (error) => {
          // The file can disappear between stat and streaming; end only this response.
          response.destroy(error);
        })
        .pipe(response);
    };

    handle().catch(() => {
      if (response.headersSent) {
        response.destroy();
        return;
      }
      sendText(response, 500, "Internal server error");
    });
  });
}
