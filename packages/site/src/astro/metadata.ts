export interface OgRouteManifestLike {
  routes: Record<
    string,
    {
      images: readonly { primary?: boolean; url: string }[];
      pathname: string;
    }
  >;
}

export function normalizePathname(pathname: string): string {
  return pathname.replace(/\/+$/u, "") || "/";
}

function withTrailingSlash(siteUrl: string | URL): string {
  const href = String(siteUrl);
  return href.endsWith("/") ? href : `${href}/`;
}

export function resolveManifestOgImage(
  manifest: OgRouteManifestLike,
  pathname: string,
  siteUrl: string | URL,
): string | undefined {
  const normalized = normalizePathname(pathname);
  const route = Object.values(manifest.routes).find((entry) => normalizePathname(entry.pathname) === normalized);
  const primary = route?.images.find((image) => image.primary);
  return primary?.url ? new URL(primary.url, siteUrl).href : undefined;
}

export interface LocaleAlternate {
  href: string;
  hreflang: string;
}

export function buildLocaleAlternates(input: {
  defaultLocale: string;
  locales: readonly string[];
  pathname: string;
  siteUrl: string;
}): LocaleAlternate[] {
  const cleanOrigin = input.siteUrl.replace(/\/+$/u, "");
  const cleanPath = input.pathname.startsWith("/") ? input.pathname : `/${input.pathname}`;
  const alternates: LocaleAlternate[] = [];

  for (const locale of input.locales) {
    const localizedPath =
      locale === input.defaultLocale ? cleanPath : `/${locale}${cleanPath === "/" ? "/" : cleanPath}`;
    alternates.push({
      href: `${cleanOrigin}${localizedPath}`,
      hreflang: locale,
    });
  }

  alternates.push({
    href: `${cleanOrigin}${cleanPath}`,
    hreflang: "x-default",
  });
  return alternates;
}

export interface LlmsTxtSection {
  links: readonly { description?: string; href: string; title: string }[];
  title: string;
}

function singleLine(value: string): string {
  return value.replace(/\s+/gu, " ").trim();
}

export function renderLlmsTxt(input: {
  name: string;
  sections: readonly LlmsTxtSection[];
  siteUrl: string;
  summary: string;
}): string {
  const lines = [`# ${singleLine(input.name)}`, "", `> ${singleLine(input.summary)}`, ""];
  for (const section of input.sections) {
    lines.push(`## ${singleLine(section.title)}`, "");
    for (const link of section.links) {
      const absolute = new URL(link.href, withTrailingSlash(input.siteUrl)).href;
      const description = singleLine(link.description ?? "");
      lines.push(`- [${singleLine(link.title)}](${absolute})${description ? `: ${description}` : ""}`);
    }
    lines.push("");
  }
  return `${lines.join("\n").trimEnd()}\n`;
}

/** Robots policy pointing at `@astrojs/sitemap`'s `sitemap-index.xml` (resolved under any `siteUrl` base path). */
export function renderRobotsTxt(siteUrl: string, disallow: readonly string[] = []): string {
  const lines = ["User-agent: *", "Allow: /"];
  for (const path of disallow) {
    lines.push(`Disallow: ${singleLine(path)}`);
  }
  lines.push("", `Sitemap: ${new URL("sitemap-index.xml", withTrailingSlash(siteUrl)).href}`, "");
  return lines.join("\n");
}
