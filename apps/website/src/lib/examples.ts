import { packageVersion } from "./packages";

// Quickstart code samples. They live in a module because Astro frontmatter cannot hold a template literal with a
// "---" line, which every .astro sample has.

export const installItems = [
  {
    code: `pnpm add @santi020k/site-astro@${packageVersion} @santi020k/lumen-astro@6 @santi020k/og@2
pnpm add @astrojs/sitemap @astrojs/markdown-satteri
pnpm add -D @santi020k/site-verify@${packageVersion} @santi020k/site-brand@${packageVersion}
pnpm add -D @playwright/test @axe-core/playwright
pnpm exec playwright install chromium`,
    label: "pnpm",
    language: "shell",
    value: "pnpm",
  },
  {
    code: `npm install @santi020k/site-astro@${packageVersion} @santi020k/lumen-astro@6 @santi020k/og@2
npm install @astrojs/sitemap @astrojs/markdown-satteri
npm install -D @santi020k/site-verify@${packageVersion} @santi020k/site-brand@${packageVersion}
npm install -D @playwright/test @axe-core/playwright
npx playwright install chromium`,
    label: "npm",
    language: "shell",
    value: "npm",
  },
] as const;

export const configItems = [
  {
    code: `import { satteri } from "@astrojs/markdown-satteri";
import sitemap from "@astrojs/sitemap";
import { santiSite, scrollableTables } from "@santi020k/site-astro";
import { defineConfig } from "astro/config";

export default defineConfig({
  integrations: [
    sitemap(),
    santiSite({
      // Dev only: an in-memory Observatory feedback API. Builds never include it.
      observatory: { localMock: true, projectSlug: "coolstead" },
    }),
  ],
  // Optional: wide Markdown tables scroll on phones instead of overflowing the page.
  markdown: { processor: satteri({ hastPlugins: [() => scrollableTables()] }) },
  output: "static",
  site: "https://coolstead.santi020k.com",
  trailingSlash: "always",
});`,
    label: "astro.config.mjs",
    language: "javascript",
    value: "config",
  },
] as const;

export const layoutItems = [
  {
    code: `---
import SiteDocument from "@santi020k/site-astro/components/SiteDocument.astro";
import type { PageMetadata } from "@santi020k/og/metadata";
import routeManifest from "../../public/og/manifest.json";
import SiteFooter from "../components/SiteFooter.astro";
import SiteHeader from "../components/SiteHeader.astro";
import { site, siteName } from "../lib/seo";

interface Props {
  page: PageMetadata;
}
---

<SiteDocument
  page={Astro.props.page}
  routeManifest={routeManifest}
  site={site.options}
  siteName={siteName}
  themeStorageKey="coolstead-theme"
>
  <SiteHeader slot="header" />
  <slot />
  <SiteFooter slot="footer" />
</SiteDocument>`,
    label: "BaseLayout.astro",
    language: "astro",
    value: "layout",
  },
  {
    code: `---
import LegalShell from "@santi020k/site-astro/components/LegalShell.astro";
import BaseLayout from "../layouts/BaseLayout.astro";
import { privacyPage } from "../lib/seo";
---

<BaseLayout page={privacyPage}>
  <LegalShell effectiveDate="2026-12-18" summary="What we collect and why." title="Privacy policy">
    <h2>What we collect</h2>
    <p>…</p>
  </LegalShell>
</BaseLayout>`,
    label: "privacy.astro",
    language: "astro",
    value: "privacy",
  },
] as const;

export const iconItems = [
  {
    code: `import { fileURLToPath } from "node:url";
import { writeIconSet } from "@santi020k/site-brand";

// Writes mask-icon.svg, maskable-icon.svg, and a 180×180 apple-touch-icon.png next to the favicon.
await writeIconSet({
  faviconPath: fileURLToPath(new URL("../public/favicon.svg", import.meta.url)),
  outputDir: fileURLToPath(new URL("../public", import.meta.url)),
});`,
    label: "scripts/generate-icons.mjs",
    language: "javascript",
    value: "icons",
  },
  {
    code: `{
  "scripts": {
    "build": "node scripts/generate-icons.mjs && astro build",
    "audit": "node scripts/audit-site.mjs",
    "test:e2e": "playwright test"
  }
}`,
    label: "package.json",
    language: "json",
    value: "scripts",
  },
] as const;

export const auditItems = [
  {
    code: `import process from "node:process";
import { fileURLToPath } from "node:url";
import { auditBuiltSite } from "@santi020k/site-verify";

const result = await auditBuiltSite({
  distDir: fileURLToPath(new URL("../dist", import.meta.url)),
  requireLlmsTxt: true,
  requiredRoutes: ["/", "/pricing/", "/privacy/", "/404.html"],
  siteUrl: "https://coolstead.santi020k.com",
});

for (const { code, message, route } of result.findings) {
  process.stderr.write(\`[\${code}] \${route}: \${message}\\n\`);
}
process.exit(result.ok ? 0 : 1);`,
    label: "scripts/audit-site.mjs",
    language: "javascript",
    value: "audit",
  },
] as const;

export const testItems = [
  {
    code: `import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  projects: [
    { name: "desktop", use: devices["Desktop Chrome"] },
    { name: "mobile", use: devices["Pixel 7"] },
  ],
  use: { baseURL: "http://127.0.0.1:4398" },
  webServer: {
    command: "node scripts/serve-static.mjs",
    reuseExistingServer: false,
    url: "http://127.0.0.1:4398",
  },
});`,
    label: "playwright.config.ts",
    language: "typescript",
    value: "config",
  },
  {
    code: `import { createStaticPreviewServer } from "@santi020k/site-verify";

// Serves dist like Cloudflare static assets: 404.html for missing routes, the headers from
// dist/_headers (your production CSP included), and never a file outside dist.
createStaticPreviewServer("dist").listen(4398, "127.0.0.1");`,
    label: "scripts/serve-static.mjs",
    language: "javascript",
    value: "server",
  },
  {
    code: `import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { runRouteContract } from "@santi020k/site-verify";

const routes = ["/", "/pricing/", "/privacy/"];

for (const colorScheme of ["light", "dark"] as const) {
  for (const route of routes) {
    test(\`\${route} meets the contract in \${colorScheme} mode\`, async ({ page }) => {
      const report = await runRouteContract({
        analyzeAccessibility: async () => (await new AxeBuilder({ page }).analyze()).violations,
        colorScheme,
        page,
        route,
      });
      expect(report.hasHorizontalOverflow, route).toBe(false);
      expect(report.h1Count, route).toBe(1);
      expect(report.violations, route).toEqual([]);
      // Script errors and Content-Security-Policy violations while the route loaded.
      expect(report.consoleErrors, route).toEqual([]);
    });
  }
}`,
    label: "tests/site.spec.ts",
    language: "typescript",
    value: "spec",
  },
] as const;
