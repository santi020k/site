import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { runRouteContract } from "@santi020k/site/verify";
import routeManifest from "../public/og/manifest.json" with { type: "json" };
import { packageVersion, sitePackages } from "../src/lib/packages";

const routes = [
  "/",
  "/quickstart/",
  "/packages/",
  ...sitePackages.map(({ slug }) => `/packages/${slug}/`),
  "/privacy/",
];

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
  const npm = tablist.getByRole("tab", { name: "npm" });
  const local = tablist.getByRole("tab", { name: "Local build" });
  await expect(page.getByText("npm install @santi020k/site", { exact: false })).toBeVisible();
  await npm.focus();
  await page.keyboard.press("ArrowRight");
  await expect(local).toBeFocused();
  await expect(page.getByText(`cp ../site/dist/${packageVersion}/santi020k-site.tgz`, { exact: false })).toBeVisible();
});

test("links every module to one npm package and supports a local build", async ({ page }) => {
  for (const { slug } of sitePackages) {
    const response = await page.request.get(`/packages/${slug}/`);
    expect(response.ok()).toBeTruthy();
    const html = await response.text();
    expect(html).toContain('href="/quickstart/#install"');
    expect(html).toContain('href="https://www.npmjs.com/package/@santi020k/site"');
    expect(html).not.toContain("www.npmjs.com/package/@santi020k/site-");
  }
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/quickstart/#install");
  await expect(page.locator("h2#install")).toBeVisible();
  const npm = page.locator('[role="tabpanel"]:visible').filter({ hasText: "npm install @santi020k/site" });
  await expect(npm.locator("pre")).toBeVisible();
  expect(await npm.locator("pre").evaluate((node) => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
  await page.getByRole("tab", { name: "Local build" }).click();
  const local = page.locator('[role="tabpanel"]:visible').filter({ hasText: "pnpm run pack:local" });
  await expect(local).toContainText("npm install ./vendor/santi020k-site.tgz");
  expect(await local.locator("pre").evaluate((node) => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`the header, artwork and manifest match the favicon in ${colorScheme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);
    await expect(page.locator('link[rel="icon"]')).toHaveAttribute("href", "/favicon.svg");
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/site.webmanifest");

    const favicon = await page.request.get("/favicon.svg");
    const mark = await page.evaluate(
      (svg) => {
        const icon = new DOMParser().parseFromString(svg, "image/svg+xml");
        return {
          paths: Array.from(icon.querySelectorAll("path"), (path) => [
            path.getAttribute("d"),
            path.getAttribute("fill"),
          ]),
          tile: icon.querySelector("#tile")?.getAttribute("fill"),
        };
      },
      await favicon.text(),
    );
    expect(mark.paths).toHaveLength(2);
    expect(mark.tile).toMatch(/^#[0-9a-f]{6}$/iu);
    const manifest = await page.request.get("/site.webmanifest");
    expect(await manifest.json()).toMatchObject({ theme_color: mark.tile });
    for (const svg of [page.locator(".masthead-brand svg"), page.locator(".hero-art")]) {
      await expect(svg).toBeVisible();
      expect(await svg.locator("rect").first().getAttribute("fill")).toBe(mark.tile);
      const paths = await svg
        .locator("path[fill]")
        .evaluateAll((nodes) => nodes.map((path) => [path.getAttribute("d"), path.getAttribute("fill")]));
      expect(paths).toEqual(mark.paths);
    }
  });

  test(`wide guide tables scroll by keyboard in ${colorScheme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto("/packages/site-verify/");
    const table = page.getByRole("region", { name: "auditBuiltSite(options) (table)" });
    await table.focus();
    await table.press("ArrowRight");
    await expect(table).toBeFocused();
    await expect(table).toHaveCSS("outline-style", "solid");
    await expect.poll(() => table.evaluate((node) => node.scrollLeft)).toBeGreaterThan(0);
    expect(await page.evaluate(() => window.scrollX)).toBe(0);
  });

  for (const route of routes) {
    test(`${route} meets accessibility and layout contracts in ${colorScheme} mode`, async ({ page }) => {
      const report = await runRouteContract({
        analyzeAccessibility: async () => (await new AxeBuilder({ page }).analyze()).violations,
        colorScheme,
        page,
        route,
      });
      expect(report.hasHorizontalOverflow, `Overflow on ${route} (${colorScheme})`).toBe(false);
      expect(report.h1Count, `Single H1 on ${route}`).toBe(1);
      expect(report.violations, `Violations on ${route} (${colorScheme})`).toEqual([]);
      // The preview server applies public/_headers, so a CSP that blocks the theme script fails here.
      expect(report.consoleErrors, `Console errors on ${route} (${colorScheme})`).toEqual([]);
    });
  }
}

test("serves the production security headers from public/_headers", async ({ request }) => {
  const page = await request.get("/quickstart/");
  expect(page.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(page.headers()["x-frame-options"]).toBe("DENY");

  const hidden = await request.get("/_headers");
  expect(hidden.status()).toBe(404);
});

test("respects reduced motion and provides a keyboard shortcut to the main content", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/quickstart/");
  await expect(page.locator("html")).toHaveCSS("scroll-behavior", "auto");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#main-content")).toBeFocused();
});

test("floats the back-to-top button and ends every page at the footer", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/packages/site-verify/");
  const footer = page.locator(".site-footer");
  const gap = await footer.evaluate(
    (node) => document.documentElement.scrollHeight - (node.getBoundingClientRect().bottom + window.scrollY),
  );
  expect(Math.abs(gap)).toBeLessThanOrEqual(1);

  const button = page.getByRole("button", { name: "Back to top" });
  await expect(button).toBeHidden();
  await page.evaluate(() => window.scrollTo(0, 1200));
  await expect(button).toBeInViewport({ ratio: 1 });
  await button.click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await expect(page.locator("#main-content")).toBeFocused();
});

test("lines the header up with the main column", async ({ page }) => {
  for (const width of [375, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/packages/");
    const brand = await page.locator(".masthead-brand").boundingBox();
    const heading = await page.getByRole("heading", { level: 1 }).boundingBox();
    expect(Math.abs((brand?.x ?? 0) - (heading?.x ?? Number.NaN)), `${width}px`).toBeLessThanOrEqual(1);
  }
});

test("keeps long exports and guide navigation inside a narrow phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  for (const route of ["/quickstart/", "/packages/", "/packages/site-feedback/"]) {
    await page.goto(route);
    await page.evaluate(() => document.fonts.ready);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, route).toBeLessThanOrEqual(1);
  }
  const pager = page.getByRole("navigation", { name: "More modules" });
  await expect(pager.getByRole("link")).toHaveCount(2);
  await pager.scrollIntoViewIfNeeded();
  for (const link of await pager.getByRole("link").all()) await expect(link).toBeInViewport({ ratio: 1 });
});

test("opens each package guide from the package index", async ({ page }) => {
  await page.goto("/packages/");

  for (const pkg of sitePackages) {
    await expect(page.getByRole("link", { exact: true, name: pkg.name })).toHaveAttribute(
      "href",
      `/packages/${pkg.slug}/`,
    );
  }

  await page.getByRole("link", { exact: true, name: "@santi020k/site/verify" }).click();
  await expect(page).toHaveURL(/\/packages\/site-verify\/$/u);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("@santi020k/site/verify");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    "https://site.santi020k.com/packages/site-verify/",
  );
  await expect(page.getByRole("navigation", { name: "Breadcrumb" })).toContainText("Packages");
  await expect(page.getByRole("link", { name: "Changelog", exact: true })).toHaveAttribute(
    "href",
    "https://github.com/santi020k/site/blob/main/packages/site/CHANGELOG.md",
  );
  await expect(page.getByRole("heading", { level: 2, name: "Install" })).toBeVisible();
  // README tables scroll inside a labelled, focusable region instead of widening the page.
  await expect(page.getByRole("region", { name: "auditBuiltSite(options) (table)" })).toBeVisible();

  // The outline is a desktop sidebar; small screens read the guide top to bottom.
  const outline = page.getByRole("navigation", { name: "On this page" });
  if (await outline.isVisible()) {
    await outline.getByRole("link", { name: "runRouteContract(input)" }).click();
    await expect(page).toHaveURL(/#runRouteContractInput$/iu);
  }

  await page.getByRole("link", { name: /Next\s*@santi020k\/site\/brand/u }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("@santi020k/site/brand");
});

test("serves llms.txt, robots.txt, and branded 404 page", async ({ page }) => {
  const llms = await page.request.get("/llms.txt");
  expect(llms.status()).toBe(200);
  const llmsText = await llms.text();
  expect(llmsText).toContain("Site by santi020k");
  expect(llmsText).toContain("https://site.santi020k.com/packages/site-verify/");

  const notFound = await page.goto("/missing-route/");
  expect(notFound?.status()).toBe(404);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/u);
});
