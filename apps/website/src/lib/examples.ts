export const docShellItems = [
  {
    code: `---
import SiteDocument from "@santi020k/site-astro/components/SiteDocument.astro";
import routeManifest from "../../public/og/manifest.json";
import { mySite, siteName } from "../lib/seo";
---

<SiteDocument
  page={Astro.props.page}
  routeManifest={routeManifest}
  site={mySite.options}
  siteName={siteName}
  themeStorageKey="my-product-theme"
>
  <SiteHeader slot="header" />
  <slot />
  <SiteFooter slot="footer" />
</SiteDocument>`,
    label: "BaseLayout.astro",
    language: "astro",
    value: "layout",
  },
] as const;

export const testItems = [
  {
    code: `import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { runRouteContract } from "@santi020k/site-verify";

for (const colorScheme of ["light", "dark"] as const) {
  test(\`home stays accessible in \${colorScheme} mode\`, async ({ page }) => {
    const report = await runRouteContract({
      analyzeAccessibility: async () => (await new AxeBuilder({ page }).analyze()).violations,
      colorScheme,
      page,
      route: "/",
    });
    expect(report.hasHorizontalOverflow).toBe(false);
    expect(report.h1Count).toBe(1);
    expect(report.violations).toEqual([]);
  });
}`,
    label: "site.spec.ts",
    language: "typescript",
    value: "spec",
  },
] as const;
