import process from "node:process";
import { fileURLToPath } from "node:url";
import { auditBuiltSite } from "@santi020k/site/verify";

const result = await auditBuiltSite({
  distDir: fileURLToPath(new URL("../dist", import.meta.url)),
  requireLlmsTxt: true,
  requiredRoutes: [
    "/",
    "/quickstart/",
    "/packages/",
    ...["site-astro", "site-feedback", "site-verify", "site-brand"].map((slug) => `/packages/${slug}/`),
    "/privacy/",
    "/404.html",
  ],
  siteUrl: "https://site.santi020k.com",
});

if (!result.ok) {
  for (const finding of result.findings) {
    process.stderr.write(`[${finding.code}] ${finding.route}: ${finding.message}\n`);
  }
  process.exit(1);
}
process.stdout.write(`Verified ${result.checkedRoutes} built routes with zero artifact issues.\n`);
