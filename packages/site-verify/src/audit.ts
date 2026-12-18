import { readFile, stat } from "node:fs/promises";
import path from "node:path";

export interface BuiltSiteAuditOptions {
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

async function fileExists(target: string): Promise<boolean> {
  const details = await stat(target).catch(() => null);
  return Boolean(details?.isFile());
}

function routeToHtmlPath(distDir: string, route: string): string {
  if (route === "/" || route === "") {
    return path.join(distDir, "index.html");
  }
  const clean = route.replace(/^\/+/u, "").replace(/\/+$/u, "");
  if (clean.endsWith(".html")) {
    return path.join(distDir, clean);
  }
  return path.join(distDir, clean, "index.html");
}

function checkExternalBlankLinks(html: string, route: string, findings: AuditFinding[]): void {
  const anchorMatches = html.matchAll(/<a\b([^>]*)>/giu);
  for (const match of anchorMatches) {
    const attrs = match[1] ?? "";
    if (!/target=["']_blank["']/iu.test(attrs)) continue;
    const relMatch = /rel=["']([^"']+)["']/iu.exec(attrs);
    const tokens = new Set((relMatch?.[1] ?? "").toLowerCase().split(/\s+/u));
    if (!tokens.has("noopener") || !tokens.has("noreferrer")) {
      findings.push({
        code: "unsafe-blank-link",
        message: 'External target="_blank" link is missing rel="noopener noreferrer"',
        route,
      });
    }
  }
}

export async function auditBuiltSite(options: BuiltSiteAuditOptions): Promise<BuiltSiteAuditResult> {
  const findings: AuditFinding[] = [];
  const origin = options.siteUrl.replace(/\/+$/u, "");

  if (options.requireRobotsTxt !== false && !(await fileExists(path.join(options.distDir, "robots.txt")))) {
    findings.push({ code: "missing-robots-txt", message: "Missing robots.txt in dist output", route: "/robots.txt" });
  }
  if (options.requireSitemap !== false && !(await fileExists(path.join(options.distDir, "sitemap-index.xml")))) {
    findings.push({
      code: "missing-sitemap",
      message: "Missing sitemap-index.xml in dist output",
      route: "/sitemap-index.xml",
    });
  }
  if (options.requireLlmsTxt && !(await fileExists(path.join(options.distDir, "llms.txt")))) {
    findings.push({ code: "missing-llms-txt", message: "Missing llms.txt in dist output", route: "/llms.txt" });
  }

  for (const route of options.requiredRoutes) {
    const filePath = routeToHtmlPath(options.distDir, route);
    if (!(await fileExists(filePath))) {
      findings.push({ code: "missing-route-html", message: `Expected HTML file missing: ${filePath}`, route });
      continue;
    }

    const html = await readFile(filePath, "utf8");
    const isNotFound = route.includes("404");

    if (!/<title>[^<]+<\/title>/iu.test(html)) {
      findings.push({ code: "missing-title", message: "Page is missing a non-empty <title>", route });
    }
    if (!/<meta[^>]+name=["']description["'][^>]+content=["'][^"']+["']/iu.test(html)) {
      findings.push({ code: "missing-description", message: "Page is missing a meta description", route });
    }

    const h1Count = Array.from(html.matchAll(/<h1\b/giu)).length;
    if (h1Count !== 1) {
      findings.push({ code: "invalid-h1-count", message: `Expected exactly 1 <h1>, found ${h1Count}`, route });
    }

    if (isNotFound) {
      if (!/<meta[^>]+name=["']robots["'][^>]+content=["'][^"']*noindex/iu.test(html)) {
        findings.push({ code: "404-missing-noindex", message: "404 page must declare robots noindex", route });
      }
    } else {
      if (!html.includes(`rel="canonical"`) || !html.includes(origin)) {
        findings.push({ code: "missing-canonical", message: "Indexable page is missing a canonical URL", route });
      }
      if (!/property=["']og:image["']/iu.test(html)) {
        findings.push({ code: "missing-og-image", message: "Indexable page is missing og:image metadata", route });
      }
      if (options.requireAppleTouchIcon !== false && !/rel=["']apple-touch-icon["']/iu.test(html)) {
        findings.push({
          code: "missing-apple-touch-icon",
          message: "Indexable page is missing an apple-touch-icon link",
          route,
        });
      }
    }

    checkExternalBlankLinks(html, route, findings);
  }

  return {
    checkedRoutes: options.requiredRoutes.length,
    findings,
    ok: findings.length === 0,
  };
}
