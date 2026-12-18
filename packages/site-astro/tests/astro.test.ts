import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildLocaleAlternates,
  normalizePathname,
  renderLlmsTxt,
  renderRobotsTxt,
  resolveManifestOgImage,
  santiSite,
} from "../src/index.js";

describe("@santi020k/site-astro", () => {
  it("normalizes pathnames and resolves OG manifest URLs", () => {
    assert.equal(normalizePathname("/quickstart/"), "/quickstart");
    assert.equal(normalizePathname("/"), "/");

    const url = resolveManifestOgImage(
      {
        routes: {
          "/quickstart": {
            images: [{ primary: true, url: "/og/quickstart.webp?v=1" }],
            pathname: "/quickstart",
          },
        },
      },
      "/quickstart/",
      "https://site.santi020k.com",
    );
    assert.equal(url, "https://site.santi020k.com/og/quickstart.webp?v=1");
  });

  it("builds bilingual hreflang alternates, llms.txt, and robots.txt", () => {
    const alternates = buildLocaleAlternates({
      defaultLocale: "en",
      locales: ["en", "es"],
      pathname: "/privacy/",
      siteUrl: "https://coolstead.santi020k.com",
    });
    assert.deepEqual(alternates, [
      { href: "https://coolstead.santi020k.com/privacy/", hreflang: "en" },
      { href: "https://coolstead.santi020k.com/es/privacy/", hreflang: "es" },
      { href: "https://coolstead.santi020k.com/privacy/", hreflang: "x-default" },
    ]);

    const llms = renderLlmsTxt({
      name: "Site by santi020k",
      sections: [
        {
          links: [{ description: "Install guide", href: "/quickstart/", title: "Quickstart" }],
          title: "Documentation",
        },
      ],
      siteUrl: "https://site.santi020k.com",
      summary: "Shared Astro shell for Santiago-owned sites.",
    });
    assert.match(llms, /# Site by santi020k/u);
    assert.match(llms, /https:\/\/site\.santi020k\.com\/quickstart\//u);

    const robots = renderRobotsTxt("https://site.santi020k.com", ["/admin/"]);
    assert.match(robots, /Disallow: \/admin\//u);
    assert.match(robots, /Sitemap: https:\/\/site\.santi020k\.com\/sitemap-index\.xml/u);
  });

  it("registers the Astro integration hook and configures Vite chunking and feedback proxy", () => {
    const integration = santiSite({
      observatory: { apiOrigin: "http://127.0.0.1:8787", projectSlug: "coolstead" },
    });
    assert.equal(integration.name, "@santi020k/site-astro");

    let capturedConfig: Record<string, unknown> | undefined;
    const setupHook = integration.hooks["astro:config:setup"];
    assert.ok(setupHook);
    void setupHook({
      updateConfig: (config: Record<string, unknown>) => {
        capturedConfig = config;
      },
    } as never);

    assert.ok(capturedConfig?.vite);
  });
});
