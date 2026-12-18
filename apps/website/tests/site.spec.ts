import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { runRouteContract } from "@santi020k/site-verify";
import routeManifest from "../public/og/manifest.json" with { type: "json" };
import { packageVersion } from "../src/lib/packages";

const routes = ["/", "/quickstart/", "/packages/", "/privacy/"] as const;

test("renders home page metadata, OG image, and install tabs", async ({ page }) => {
  await page.goto("/");

  await expect(page).toHaveTitle("One Astro shell for every product site · Site by santi020k");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("One Astro shell. Every product site.");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://site.santi020k.com/");
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute("href", "/apple-touch-icon.png");

  const homeImage = routeManifest.routes["/"].images.find(({ primary }) => primary);
  expect(homeImage).toBeDefined();
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
    "content",
    new URL(homeImage?.url ?? "", "https://site.santi020k.com").href,
  );

  const tablist = page.getByRole("tablist", { name: "Install site packages" });
  const pnpmTab = tablist.getByRole("tab", { name: "pnpm" });
  const npmTab = tablist.getByRole("tab", { name: "npm", exact: true });
  await pnpmTab.focus();
  await page.keyboard.press("ArrowRight");
  await expect(npmTab).toBeFocused();
  await expect(page.getByText(`npm install @santi020k/site-astro@${packageVersion}`, { exact: false })).toBeVisible();
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`passes site-verify accessibility and layout contracts in ${colorScheme} mode`, async ({ page }) => {
    for (const route of routes) {
      const report = await runRouteContract({
        analyzeAccessibility: async () => (await new AxeBuilder({ page }).analyze()).violations,
        colorScheme,
        page,
        route,
      });
      expect(report.hasHorizontalOverflow, `Overflow on ${route} (${colorScheme})`).toBe(false);
      expect(report.h1Count, `Single H1 on ${route}`).toBe(1);
      expect(report.violations, `Violations on ${route} (${colorScheme})`).toEqual([]);
    }
  });
}

test("serves llms.txt, robots.txt, and branded 404 page", async ({ page }) => {
  const llms = await page.request.get("/llms.txt");
  expect(llms.status()).toBe(200);
  expect(await llms.text()).toContain("Site by santi020k");

  const notFound = await page.goto("/missing-route/");
  expect(notFound?.status()).toBe(404);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/u);
});
