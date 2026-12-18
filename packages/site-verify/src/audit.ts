import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { parseHeadersFile } from "./headers.js";

export interface BuiltSiteAuditOptions {
  /**
   * Check that internal links, their `#fragment` targets, and referenced images, icons, stylesheets, and manifests
   * exist in `distDir`. External URLs are never fetched. Default: true.
   */
  checkLinks?: boolean;
  /**
   * Check that `sitemap-index.xml` lists every audited indexable route and no `noindex` route. Runs only when the
   * sitemap exists. Default: true.
   */
  checkSitemapCoverage?: boolean;
  distDir: string;
  requireAppleTouchIcon?: boolean;
  requireLlmsTxt?: boolean;
  requireRobotsTxt?: boolean;
  requireSitemap?: boolean;
  requiredRoutes: readonly string[];
  siteUrl: string;
}

export interface AuditFinding {
  code: string;
  message: string;
  route: string;
}

export interface BuiltSiteAuditResult {
  checkedRoutes: number;
  findings: AuditFinding[];
  ok: boolean;
}

interface HtmlTag {
  attributes: Map<string, string>;
  name: string;
}

interface PageReference {
  /** `link` must resolve to a page or file, and its fragment to an id; `asset` must resolve to a file. */
  kind: "asset" | "link";
  value: string;
}

interface AuditedPage {
  ids: Set<string>;
  indexable: boolean;
  references: PageReference[];
}

const ASSET_LINK_TYPES = [
  "apple-touch-icon",
  "icon",
  "manifest",
  "mask-icon",
  "modulepreload",
  "preload",
  "stylesheet",
];

async function fileExists(target: string): Promise<boolean> {
  const details = await stat(target).catch(() => null);
  return Boolean(details?.isFile());
}

function isInside(root: string, target: string): boolean {
  const relative = path.relative(root, target);
  return relative !== "" && relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

/** Candidate HTML files for a route, covering Astro's `directory` (default) and `file` build formats. */
function routeToHtmlPaths(distDir: string, route: string): string[] {
  const clean = route.split(/[?#]/u)[0]?.replace(/^\/+/u, "").replace(/\/+$/u, "") ?? "";
  if (clean === "") return [path.join(distDir, "index.html")];
  if (clean.endsWith(".html")) return [path.join(distDir, clean)];
  return [path.join(distDir, clean, "index.html"), path.join(distDir, `${clean}.html`)];
}

const NAMED_ENTITIES: Record<string, string> = { amp: "&", apos: "'", gt: ">", lt: "<", nbsp: "\u00a0", quot: '"' };

function decodeEntities(value: string): string {
  return value.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/giu, (entity, body: string) => {
    if (body.startsWith("#x") || body.startsWith("#X")) return String.fromCodePoint(Number.parseInt(body.slice(2), 16));
    if (body.startsWith("#")) return String.fromCodePoint(Number.parseInt(body.slice(1), 10));
    return NAMED_ENTITIES[body.toLowerCase()] ?? entity;
  });
}

/** Removes markup that never renders as document elements, so strings in scripts or comments cannot match. */
function stripInertMarkup(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/gu, "")
    .replace(/<(script|style|template|textarea)\b[^>]*>[\s\S]*?<\/\1\s*>/giu, "");
}

const TAG_PATTERN = /<([a-z][\w:-]*)((?:\s+[^\s"'>/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*\/?>/giu;
const ATTRIBUTE_PATTERN = /([^\s"'>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/gu;

function parseTags(html: string): HtmlTag[] {
  const tags: HtmlTag[] = [];
  for (const match of html.matchAll(TAG_PATTERN)) {
    const attributes = new Map<string, string>();
    for (const attribute of (match[2] ?? "").matchAll(ATTRIBUTE_PATTERN)) {
      const name = attribute[1]?.toLowerCase();
      if (!name || attributes.has(name)) continue;
      attributes.set(name, decodeEntities(attribute[2] ?? attribute[3] ?? attribute[4] ?? ""));
    }
    tags.push({ attributes, name: (match[1] ?? "").toLowerCase() });
  }
  return tags;
}

function tokens(value: string | undefined): Set<string> {
  return new Set((value ?? "").toLowerCase().split(/\s+/u).filter(Boolean));
}

function splitDocument(html: string): { body: string; head: string } {
  const headStart = /<head\b[^>]*>/iu.exec(html);
  const headEnd = /<\/head\s*>/iu.exec(html);
  if (headStart && headEnd && headEnd.index > headStart.index) {
    return {
      body: html.slice(headEnd.index),
      head: html.slice(headStart.index + headStart[0].length, headEnd.index),
    };
  }
  const bodyStart = /<body\b/iu.exec(html)?.index ?? html.length;
  return { body: html.slice(bodyStart), head: html.slice(0, bodyStart) };
}

function absoluteHttpUrl(value: string | undefined): URL | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url : undefined;
  } catch {
    return undefined;
  }
}

/** Compares URL paths ignoring trailing slashes and `index.html`/`.html` suffixes. */
function comparablePath(pathname: string): string {
  return (
    pathname
      .replace(/\/index\.html$/u, "/")
      .replace(/\.html$/u, "")
      .replace(/\/+$/u, "") || "/"
  );
}

function isNotFoundRoute(route: string): boolean {
  return /^\/*404(?:\.html|\/)?$/u.test(route.trim());
}

function auditPage(
  html: string,
  route: string,
  options: { requireAppleTouchIcon: boolean; siteUrl: URL },
  findings: AuditFinding[],
): AuditedPage {
  const add = (code: string, message: string) => findings.push({ code, message, route });
  const visible = stripInertMarkup(html);
  const { body, head } = splitDocument(visible);
  const headTags = parseTags(head);
  const allTags = parseTags(visible);

  const htmlTag = allTags.find((tag) => tag.name === "html");
  if (!htmlTag?.attributes.get("lang")?.trim()) {
    add("missing-lang", "The <html> element is missing a non-empty lang attribute");
  }

  // Only <title> inside <head>; inline SVG icons legitimately contain their own <title> elements.
  const titles = Array.from(head.matchAll(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/giu), (match) =>
    decodeEntities(match[1] ?? "").trim(),
  );
  if (!titles[0]) {
    add("missing-title", "Page is missing a non-empty <title>");
  } else if (titles.length > 1) {
    add("duplicate-title", `Expected 1 <title> in <head>, found ${titles.length}`);
  }

  const metaNamed = (name: string) =>
    headTags.filter((tag) => tag.name === "meta" && tag.attributes.get("name")?.toLowerCase() === name);
  const descriptions = metaNamed("description");
  if (!descriptions.some((tag) => tag.attributes.get("content")?.trim())) {
    add("missing-description", "Page is missing a meta description");
  } else if (descriptions.length > 1) {
    add("duplicate-description", `Expected 1 meta description, found ${descriptions.length}`);
  }

  const h1Count = Array.from(body.matchAll(/<h1\b/giu)).length;
  if (h1Count !== 1) {
    add("invalid-h1-count", `Expected exactly 1 <h1>, found ${h1Count}`);
  }

  const noindex = metaNamed("robots").some((tag) =>
    tokens(tag.attributes.get("content")?.replace(/,/gu, " ")).has("noindex"),
  );
  if (isNotFoundRoute(route)) {
    if (!noindex) add("404-missing-noindex", "404 page must declare robots noindex");
  } else if (!noindex) {
    auditIndexableHead(headTags, route, options, add);
  }

  const ids = new Map<string, number>();
  for (const tag of allTags) {
    const id = tag.attributes.get("id");
    if (id) ids.set(id, (ids.get(id) ?? 0) + 1);
  }
  for (const [id, count] of ids) {
    if (count > 1) add("duplicate-id", `Element id "${id}" is used ${count} times`);
  }

  for (const tag of allTags) {
    if (tag.name !== "a" || tag.attributes.get("target")?.toLowerCase() !== "_blank") continue;
    const rel = tokens(tag.attributes.get("rel"));
    if (!rel.has("noopener") || !rel.has("noreferrer")) {
      add(
        "unsafe-blank-link",
        `target="_blank" link to ${tag.attributes.get("href") ?? "(no href)"} is missing rel="noopener noreferrer"`,
      );
    }
  }

  for (const tag of allTags) {
    if (tag.name !== "img" || tag.attributes.has("alt")) continue;
    const role = tag.attributes.get("role")?.toLowerCase();
    if (tag.attributes.get("aria-hidden") === "true" || role === "presentation" || role === "none") continue;
    add(
      "missing-image-alt",
      `Image ${tag.attributes.get("src") ?? "(no src)"} has no alt attribute; use alt="" if it is decorative`,
    );
  }

  return {
    ids: idsOf(allTags),
    indexable: !noindex && !isNotFoundRoute(route),
    references: referencesOf(allTags),
  };
}

function idsOf(tags: readonly HtmlTag[]): Set<string> {
  const ids = new Set<string>();
  for (const tag of tags) {
    const id = tag.attributes.get("id");
    if (id) ids.add(id);
    const name = tag.name === "a" ? tag.attributes.get("name") : undefined;
    if (name) ids.add(name);
  }
  return ids;
}

function referencesOf(tags: readonly HtmlTag[]): PageReference[] {
  const references: PageReference[] = [];
  for (const tag of tags) {
    const href = tag.attributes.get("href");
    if ((tag.name === "a" || tag.name === "area") && href !== undefined) {
      references.push({ kind: "link", value: href });
    } else if (tag.name === "img" && tag.attributes.get("src")) {
      references.push({ kind: "asset", value: tag.attributes.get("src") ?? "" });
    } else if (tag.name === "link" && href) {
      const rel = tokens(tag.attributes.get("rel"));
      if (ASSET_LINK_TYPES.some((name) => rel.has(name))) references.push({ kind: "asset", value: href });
    }
  }
  return references;
}

function auditIndexableHead(
  headTags: readonly HtmlTag[],
  route: string,
  options: { requireAppleTouchIcon: boolean; siteUrl: URL },
  add: (code: string, message: string) => void,
): void {
  const linksWithRel = (rel: string) =>
    headTags.filter((tag) => tag.name === "link" && tokens(tag.attributes.get("rel")).has(rel));

  const canonicals = linksWithRel("canonical");
  const canonicalHref = canonicals[0]?.attributes.get("href");
  const canonical = absoluteHttpUrl(canonicalHref);
  if (canonicals.length === 0) {
    add("missing-canonical", "Indexable page is missing a canonical URL");
  } else if (canonicals.length > 1) {
    add("duplicate-canonical", `Expected 1 canonical link, found ${canonicals.length}`);
  } else if (canonical) {
    const expected = new URL(route.replace(/^\/+/u, ""), options.siteUrl);
    if (
      canonical.origin !== expected.origin ||
      comparablePath(canonical.pathname) !== comparablePath(expected.pathname)
    ) {
      add("canonical-mismatch", `Canonical URL ${canonical.href} does not match ${expected.href}`);
    }
  } else {
    add("invalid-canonical", `Canonical URL must be absolute http(s), found "${canonicalHref ?? ""}"`);
  }

  const ogImages = headTags.filter(
    (tag) => tag.name === "meta" && tag.attributes.get("property")?.toLowerCase() === "og:image",
  );
  const ogImage = ogImages[0]?.attributes.get("content")?.trim();
  if (!ogImage) {
    add("missing-og-image", "Indexable page is missing og:image metadata");
  } else if (!absoluteHttpUrl(ogImage)) {
    add("invalid-og-image", `og:image must be an absolute http(s) URL, found "${ogImage}"`);
  }

  if (
    options.requireAppleTouchIcon &&
    linksWithRel("apple-touch-icon").length === 0 &&
    // tilde: ignore precomposed
    linksWithRel("apple-touch-icon-precomposed").length === 0
  ) {
    add("missing-apple-touch-icon", "Indexable page is missing an apple-touch-icon link");
  }
}

type ResolvedReference =
  | { status: "external" }
  | { status: "invalid" }
  | { status: "missing"; pathname: string }
  | { file: string; fragment: string; status: "found" };

/**
 * Maps a link to a file in `distDir`, the way a static host does: `/dir/` serves `dir/index.html`, and `/name`
 * serves `name/index.html`, `name.html`, or the file `name`. Other origins, paths outside the `siteUrl` base, and
 * non-http(s) schemes such as `mailto:` are external and never fetched.
 */
async function resolveReference(
  distDir: string,
  siteUrl: URL,
  pageUrl: URL,
  value: string,
): Promise<ResolvedReference> {
  let url: URL;
  let relative: string;
  let fragment: string;
  try {
    url = new URL(value.trim(), pageUrl);
    if (url.protocol !== "http:" && url.protocol !== "https:") return { status: "external" };
    if (url.origin !== siteUrl.origin || !url.pathname.startsWith(siteUrl.pathname)) return { status: "external" };
    relative = decodeURIComponent(url.pathname.slice(siteUrl.pathname.length));
    fragment = decodeURIComponent(url.hash.slice(1));
  } catch {
    return { status: "invalid" };
  }

  const candidates =
    relative === "" || relative.endsWith("/")
      ? [path.join(distDir, relative, "index.html")]
      : [
          path.join(distDir, relative),
          path.join(distDir, relative, "index.html"),
          path.join(distDir, `${relative}.html`),
        ];
  for (const candidate of candidates) {
    if (isInside(distDir, candidate) && (await fileExists(candidate))) {
      return { file: candidate, fragment, status: "found" };
    }
  }
  return { pathname: url.pathname, status: "missing" };
}

async function auditReferences(
  pages: ReadonlyMap<string, { audited: AuditedPage; file: string }>,
  distDir: string,
  siteUrl: URL,
  findings: AuditFinding[],
): Promise<void> {
  const idsByFile = new Map<string, Promise<Set<string>>>();
  for (const { audited, file } of pages.values()) idsByFile.set(file, Promise.resolve(audited.ids));
  const idsFor = (file: string): Promise<Set<string>> => {
    let ids = idsByFile.get(file);
    if (!ids) {
      ids = readFile(file, "utf8").then((html) => idsOf(parseTags(stripInertMarkup(html))));
      idsByFile.set(file, ids);
    }
    return ids;
  };

  const checks = [...pages].map(async ([route, { audited }]) => {
    const pageUrl = new URL(route.replace(/^\/+/u, ""), siteUrl);
    const pageFindings: AuditFinding[] = [];
    const reported = new Set<string>();
    const add = (code: string, value: string, message: string) => {
      if (reported.has(`${code} ${value}`)) return;
      reported.add(`${code} ${value}`);
      pageFindings.push({ code, message, route });
    };

    for (const { kind, value } of audited.references) {
      const trimmed = value.trim();
      if (trimmed === "" || trimmed === "#") continue;
      if (kind === "link" && trimmed.startsWith("#")) {
        const id = safeDecode(trimmed.slice(1));
        if (id === undefined) add("invalid-link", value, `Link ${value} has malformed percent-encoding`);
        else if (id.toLowerCase() !== "top" && !audited.ids.has(id)) {
          add("broken-fragment", value, `Link ${value} points to an id that is not on this page`);
        }
        continue;
      }

      const target = await resolveReference(distDir, siteUrl, pageUrl, trimmed);
      if (target.status === "invalid") {
        add("invalid-link", value, `Reference ${value} is not a valid URL`);
      } else if (target.status === "missing") {
        add(
          kind === "asset" ? "missing-asset" : "broken-link",
          value,
          `${kind === "asset" ? "Asset" : "Link"} ${value} does not match a file in the dist directory`,
        );
      } else if (
        target.status === "found" &&
        kind === "link" &&
        target.fragment &&
        target.fragment.toLowerCase() !== "top" &&
        target.file.endsWith(".html") &&
        !(await idsFor(target.file)).has(target.fragment)
      ) {
        add("broken-fragment", value, `Link ${value} points to an id that is not on the target page`);
      }
    }
    return pageFindings;
  });
  // Pages are checked in parallel; their findings keep the route order.
  for (const pageFindings of await Promise.all(checks)) findings.push(...pageFindings);
}

function safeDecode(value: string): string | undefined {
  try {
    return decodeURIComponent(value);
  } catch {
    return undefined;
  }
}

function sitemapLocations(xml: string): string[] {
  return Array.from(xml.matchAll(/<loc>\s*([^<]*?)\s*<\/loc>/giu), (match) => decodeEntities(match[1] ?? ""));
}

/** Reads `sitemap-index.xml` and the sitemaps it lists from `distDir`, and returns the page URLs they contain. */
async function readSitemapPaths(distDir: string, siteUrl: URL): Promise<Set<string>> {
  const index = await readFile(path.join(distDir, "sitemap-index.xml"), "utf8");
  const paths = new Set<string>();
  const sitemaps = await Promise.all(
    sitemapLocations(index).map(async (location) => {
      const url = absoluteHttpUrl(location);
      if (!url || url.origin !== siteUrl.origin || !url.pathname.startsWith(siteUrl.pathname)) return "";
      const file = path.join(distDir, safeDecode(url.pathname.slice(siteUrl.pathname.length)) ?? "");
      return isInside(distDir, file) && (await fileExists(file)) ? readFile(file, "utf8") : "";
    }),
  );
  for (const location of sitemaps.flatMap((xml) => sitemapLocations(xml))) {
    const url = absoluteHttpUrl(location);
    if (url && url.origin === siteUrl.origin) paths.add(comparablePath(url.pathname));
  }
  return paths;
}

/**
 * Audits a built static site. Pages declaring `robots` `noindex` (and 404 routes, which must declare it)
 * skip the indexable-only checks: canonical URL, og:image, apple-touch-icon, and sitemap listing.
 */
export async function auditBuiltSite(options: BuiltSiteAuditOptions): Promise<BuiltSiteAuditResult> {
  const findings: AuditFinding[] = [];
  const distDir = path.resolve(options.distDir);
  // A trailing slash keeps any base path (e.g. `/docs/`) when resolving routes against siteUrl.
  const siteUrl = new URL(options.siteUrl.endsWith("/") ? options.siteUrl : `${options.siteUrl}/`);
  const pageOptions = { requireAppleTouchIcon: options.requireAppleTouchIcon !== false, siteUrl };
  const pages = new Map<string, { audited: AuditedPage; file: string }>();

  if (options.requireRobotsTxt !== false && !(await fileExists(path.join(distDir, "robots.txt")))) {
    findings.push({ code: "missing-robots-txt", message: "Missing robots.txt in dist output", route: "/robots.txt" });
  }
  if (options.requireSitemap !== false && !(await fileExists(path.join(distDir, "sitemap-index.xml")))) {
    findings.push({
      code: "missing-sitemap",
      message: "Missing sitemap-index.xml in dist output",
      route: "/sitemap-index.xml",
    });
  }
  if (options.requireLlmsTxt && !(await fileExists(path.join(distDir, "llms.txt")))) {
    findings.push({ code: "missing-llms-txt", message: "Missing llms.txt in dist output", route: "/llms.txt" });
  }
  // Cloudflare skips invalid _headers lines without failing the deploy, so a typo silently drops a security header.
  const headersSource = await readFile(path.join(distDir, "_headers"), "utf8").catch(() => undefined);
  for (const { line, message } of headersSource === undefined ? [] : parseHeadersFile(headersSource).problems) {
    findings.push({ code: "invalid-headers-file", message: `Line ${line}: ${message}`, route: "/_headers" });
  }

  for (const route of options.requiredRoutes) {
    const candidates = routeToHtmlPaths(distDir, route);
    if (!candidates.every((candidate) => isInside(distDir, candidate))) {
      findings.push({ code: "invalid-route", message: "Route resolves outside the dist directory", route });
      continue;
    }

    let filePath: string | undefined;
    for (const candidate of candidates) {
      if (await fileExists(candidate)) {
        filePath = candidate;
        break;
      }
    }
    if (!filePath) {
      findings.push({
        code: "missing-route-html",
        message: `Expected HTML file missing: ${candidates.join(" or ")}`,
        route,
      });
      continue;
    }

    pages.set(route, {
      audited: auditPage(await readFile(filePath, "utf8"), route, pageOptions, findings),
      file: filePath,
    });
  }

  if (options.checkLinks !== false) {
    await auditReferences(pages, distDir, siteUrl, findings);
  }

  if (options.checkSitemapCoverage !== false && (await fileExists(path.join(distDir, "sitemap-index.xml")))) {
    const listed = await readSitemapPaths(distDir, siteUrl);
    for (const [route, { audited }] of pages) {
      const expected = comparablePath(new URL(route.replace(/^\/+/u, ""), siteUrl).pathname);
      if (audited.indexable && !listed.has(expected)) {
        findings.push({ code: "missing-from-sitemap", message: "Indexable page is not listed in the sitemap", route });
      } else if (!audited.indexable && !isNotFoundRoute(route) && listed.has(expected)) {
        findings.push({ code: "noindex-in-sitemap", message: "The sitemap lists a page that declares noindex", route });
      }
    }
  }

  return {
    checkedRoutes: options.requiredRoutes.length,
    findings,
    ok: findings.length === 0,
  };
}
