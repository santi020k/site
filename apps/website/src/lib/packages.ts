import astroPackage from "../../../../packages/site-astro/package.json" with { type: "json" };

export const packageVersion = astroPackage.version;

export interface SitePackageSummary {
  exports: readonly string[];
  name: string;
  replaces: string;
  summary: string;
  tag: string;
}

export const sitePackages: readonly SitePackageSummary[] = [
  {
    exports: [
      "santiSite",
      "SiteDocument.astro",
      "LegalShell.astro",
      "resolveManifestOgImage",
      "buildLocaleAlternates",
      "renderLlmsTxt",
      "renderRobotsTxt",
    ],
    name: "@santi020k/site-astro",
    replaces:
      "Per-site Rolldown chunk hacks, BaseLayout boilerplate, LegalPage templates, and hreflang/llms.txt scripts",
    summary:
      "Astro integration configuring Lumen phone chunking and Observatory dev proxying, plus shared document/legal shells and metadata helpers.",
    tag: "Astro Shell",
  },
  {
    exports: ["createObservatoryFeedbackClient", "createLocalFeedbackVitePlugin"],
    name: "@santi020k/site-feedback",
    replaces: "Hand-rolled fetch wrappers and per-site local-feedback.mjs dev servers across product websites",
    summary:
      "Typed Observatory feedback API client for public ideas, moderated submissions, and hashed votes, paired with an offline Vite dev plugin.",
    tag: "Feedback",
  },
  {
    exports: ["auditBuiltSite", "createStaticPreviewServer", "runRouteContract"],
    name: "@santi020k/site-verify",
    replaces: "Copy-pasted serve-static.mjs, website-artifact.mjs, validate-website-seo.mjs, and Playwright axe loops",
    summary:
      "Built-HTML contract auditor, traversal-safe static preview server, and reusable Playwright + axe-core verification runner.",
    tag: "Verification",
  },
  {
    exports: ["deriveIconAssets", "writeIconSet", "renderReadmeHeroSvg"],
    name: "@santi020k/site-brand",
    replaces: "Per-repo generate-icons.mjs scripts and manually edited 1200×360 README hero SVGs",
    summary:
      "Deterministic mask-icon, maskable-icon, 180×180 apple-touch-icon.png, and light/dark README hero SVG generators.",
    tag: "Brand Assets",
  },
];
