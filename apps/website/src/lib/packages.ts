import sitePackage from "../../../../packages/site/package.json" with { type: "json" };

export const packageVersion = sitePackage.version;

export interface SitePackageSummary {
  /** Text for the Open Graph card. It fits two lines of about 40 characters, so the card never cuts it. */
  cardDescription: string;
  /** Meta description for the package guide page, at most 160 characters. */
  description: string;
  exports: readonly string[];
  name: string;
  replaces: string;
  /** Where the package code runs. */
  runtime: string;
  /** Stable path segment for existing documentation links. */
  slug: string;
  summary: string;
  tag: string;
}

export const sitePackages: readonly SitePackageSummary[] = [
  {
    cardDescription: "Layouts, metadata helpers and Markdown tables for Astro 7 sites.",
    description:
      "Astro 7 integration, SiteDocument and LegalShell layouts, Markdown table plugin, and llms.txt, robots, and hreflang helpers.",
    exports: [
      "santiSite",
      "SiteDocument.astro",
      "LegalShell.astro",
      "scrollableTables",
      "resolveManifestOgImage",
      "buildLocaleAlternates",
      "renderLlmsTxt",
      "renderRobotsTxt",
    ],
    name: "@santi020k/site/astro",
    replaces:
      "Per-site Rolldown chunk hacks, BaseLayout boilerplate, LegalPage templates, and hreflang/llms.txt scripts",
    runtime: "Astro 7 build and dev",
    slug: "site-astro",
    summary:
      "Astro integration for Lumen phone chunking and Observatory dev feedback, shared document and legal shells, a Markdown table plugin, and metadata helpers.",
    tag: "Astro Shell",
  },
  {
    cardDescription: "A typed client for ideas, votes and feedback, with an offline mock.",
    description:
      "Typed Observatory feedback client for public ideas, moderated submissions, and votes, with an offline Vite dev mock of the API.",
    exports: [
      "createObservatoryFeedbackClient",
      "createBrowserVoterToken",
      "ObservatoryFeedbackError",
      "createLocalFeedbackVitePlugin",
    ],
    name: "@santi020k/site/feedback",
    replaces: "Hand-rolled fetch wrappers and per-site local-feedback.mjs dev servers across product websites",
    runtime: "Browser and Vite dev",
    slug: "site-feedback",
    summary:
      "Typed Observatory feedback API client for public ideas, moderated submissions, and hashed votes, paired with an offline Vite dev plugin.",
    tag: "Feedback",
  },
  {
    cardDescription: "Audit built pages, preview them locally and run Playwright checks.",
    description:
      "Audit built Astro HTML for metadata, broken links, and sitemap gaps, serve dist with its _headers, and run Playwright contracts.",
    exports: ["auditBuiltSite", "createStaticPreviewServer", "runRouteContract", "parseHeadersFile", "resolveHeaders"],
    name: "@santi020k/site/verify",
    replaces: "Copy-pasted serve-static.mjs, website-artifact.mjs, validate-website-seo.mjs, and Playwright axe loops",
    runtime: "Node.js 22 and Playwright",
    slug: "site-verify",
    summary:
      "Built-HTML auditor for metadata, internal links, and sitemap coverage, a traversal-safe static preview server, and a Playwright + axe-core runner.",
    tag: "Verification",
  },
  {
    cardDescription: "Generate app icons from one favicon, and light and dark README artwork.",
    description:
      "Generate mask icons, maskable icons, and an opaque apple-touch-icon.png from one favicon.svg, plus light and dark README hero SVGs.",
    exports: ["writeIconSet", "deriveIconAssets", "renderReadmeHeroSvg"],
    name: "@santi020k/site/brand",
    replaces: "Per-repo generate-icons.mjs scripts and manually edited 1200×360 README hero SVGs",
    runtime: "Node.js 22 build",
    slug: "site-brand",
    summary:
      "Deterministic mask-icon, maskable-icon, 180×180 apple-touch-icon.png, and light/dark README hero SVG generators.",
    tag: "Brand Assets",
  },
];
