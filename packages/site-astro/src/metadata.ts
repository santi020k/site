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

export function resolveManifestOgImage(
  manifest: OgRouteManifestLike,
  pathname: string,
  siteUrl: string,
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
  links: readonly { description: string; href: string; title: string }[];
  title: string;
}

export function renderLlmsTxt(input: {
  name: string;
  sections: readonly LlmsTxtSection[];
  siteUrl: string;
  summary: string;
}): string {
  const lines = [`# ${input.name}`, "", `> ${input.summary}`, ""];
  for (const section of input.sections) {
    lines.push(`## ${section.title}`, "");
    for (const link of section.links) {
      const absolute = new URL(link.href, input.siteUrl).href;
      lines.push(`- [${link.title}](${absolute}): ${link.description}`);
    }
    lines.push("");
  }
  return `${lines.join("\n").trimEnd()}\n`;
}

export function renderRobotsTxt(siteUrl: string, disallow: readonly string[] = []): string {
  const origin = siteUrl.replace(/\/+$/u, "");
  const lines = ["User-agent: *", "Allow: /"];
  for (const path of disallow) {
    lines.push(`Disallow: ${path}`);
  }
  lines.push("", `Sitemap: ${origin}/sitemap-index.xml`, "");
  return lines.join("\n");
}
