import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import path from "node:path";

const CONTENT_TYPES = new Map<string, string>([
  [".css", "text/css; charset=utf-8"],
  [".html", "text/html; charset=utf-8"],
  [".ico", "image/x-icon"],
  [".js", "text/javascript; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".png", "image/png"],
  [".svg", "image/svg+xml"],
  [".txt", "text/plain; charset=utf-8"],
  [".webmanifest", "application/manifest+json; charset=utf-8"],
  [".webp", "image/webp"],
  [".xml", "application/xml; charset=utf-8"],
]);

async function resolveExistingFile(rootDir: string, candidates: readonly string[]): Promise<string | null> {
  const resolvedRoot = path.resolve(rootDir);
  for (const candidate of candidates) {
    const target = path.resolve(resolvedRoot, candidate);
    if (target !== resolvedRoot && !target.startsWith(`${resolvedRoot}${path.sep}`)) {
      continue;
    }
    const info = await stat(target).catch(() => null);
    if (info?.isFile()) {
      return target;
    }
  }
  return null;
}

export function createStaticPreviewServer(rootDir: string): Server {
  const resolvedRoot = path.resolve(rootDir);

  return createServer(async (request, response) => {
    const requestUrl = new URL(request.url ?? "/", "http://127.0.0.1");
    let pathname: string;
    try {
      pathname = decodeURIComponent(requestUrl.pathname);
    } catch {
      response.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
      response.end("Bad request");
      return;
    }

    const relative = pathname.replace(/^\/+/u, "");
    const candidates =
      pathname === "/" ? ["index.html"] : [relative, `${relative}.html`, path.join(relative, "index.html")];

    const matchedFile = await resolveExistingFile(resolvedRoot, candidates);
    const fallbackFile = matchedFile ? null : await resolveExistingFile(resolvedRoot, ["404.html"]);
    const targetFile = matchedFile ?? fallbackFile;

    if (!targetFile) {
      response.writeHead(404, { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" });
      response.end("Not found");
      return;
    }

    response.writeHead(matchedFile ? 200 : 404, {
      "Cache-Control": "no-store",
      "Content-Type": CONTENT_TYPES.get(path.extname(targetFile).toLowerCase()) ?? "application/octet-stream",
    });

    createReadStream(targetFile)
      .on("error", () => {
        response.destroy();
      })
      .pipe(response);
  });
}
