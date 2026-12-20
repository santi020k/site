import { composeJsonLd, defineSchema, webPageSchema, webSiteSchema } from "@santi020k/og/schema";
import { defineSite } from "@santi020k/og/site";
import { packageVersion, type SitePackageSummary, sitePackages } from "./packages.ts";

export const siteName = "Site by santi020k";
const siteUrl = "https://site.santi020k.com";
export const repositoryUrl = "https://github.com/santi020k/site";

const homeDescription =
  "Shared Astro integration, Lumen UI document shell, Observatory feedback kit, artifact verification, and brand asset generators.";
const quickstartDescription =
  "Set up Site in six steps. Install the packages, configure Astro 7, wrap the layout, generate icons, audit the build and test with Playwright.";
const packagesDescription =
  "Four modular ESM packages covering Astro shell components, Observatory feedback, static verification, and deterministic SVG/icon branding.";
const privacyDescription =
  "Privacy policy for Site by santi020k documentation, demonstrating the shared LegalShell component.";

export const siteCatalog = defineSite({
  defaults: {
    authors: ["Santiago Molina"],
    keywords: ["Astro", "Lumen UI", "Open Graph", "Observatory", "Playwright", "axe-core", "llms.txt"],
    locale: "en_US",
    robots: {
      follow: true,
      index: true,
      maxImagePreview: "large",
      maxSnippet: -1,
      maxVideoPreview: -1,
    },
    twitter: { card: "summary_large_image" },
    type: "website",
  },
  locale: "en_US",
  publicImagePath: "/og",
  siteName,
  siteUrl,
  titleTemplate: `%s · ${siteName}`,
});

export const homePage = siteCatalog.page({
  description: homeDescription,
  image: {
    alt: `${siteName} — one Astro shell for every product site`,
    height: 630,
    output: "home.webp",
    width: 1200,
  },
  pathname: "/",
  schemaTypes: ["WebSite", "SoftwareSourceCode"],
  title: "One Astro shell for every product site",
});

export const quickstartPage = siteCatalog.page({
  description: quickstartDescription,
  image: {
    alt: `${siteName} — quickstart for Astro product and docs sites`,
    height: 630,
    output: "quickstart.webp",
    width: 1200,
  },
  pathname: "/quickstart/",
  schemaTypes: ["WebPage"],
  title: "Quickstart",
});

export const packagesPage = siteCatalog.page({
  description: packagesDescription,
  image: {
    alt: `${siteName} — four focused site packages`,
    height: 630,
    output: "packages.webp",
    width: 1200,
  },
  pathname: "/packages/",
  schemaTypes: ["WebPage"],
  title: "Packages",
});

export const privacyPage = siteCatalog.page({
  description: privacyDescription,
  image: {
    alt: `${siteName} — privacy policy rendered with LegalShell`,
    height: 630,
    output: "privacy.webp",
    width: 1200,
  },
  pathname: "/privacy/",
  schemaTypes: ["WebPage"],
  title: "Privacy",
});

const packagePages = new Map(
  sitePackages.map((pkg) => [
    pkg.slug,
    siteCatalog.page({
      description: pkg.description,
      image: {
        alt: `${pkg.name} — ${pkg.tag.toLowerCase()} package for Astro sites`,
        height: 630,
        output: `package-${pkg.slug}.webp`,
        width: 1200,
      },
      pathname: `/packages/${pkg.slug}/`,
      schemaTypes: ["WebPage", "SoftwareSourceCode"],
      title: pkg.name,
    }),
  ]),
);

export function packagePage(pkg: SitePackageSummary) {
  const page = packagePages.get(pkg.slug);
  if (!page) {
    throw new Error(`No page metadata for ${pkg.name}`);
  }
  return page;
}

export const notFoundPage = siteCatalog.page({
  description: "The requested Site documentation page could not be found.",
  pathname: "/404.html",
  robots: { follow: false, index: false },
  title: "Page not found",
});

const author = defineSchema({
  "@id": "https://santi020k.com/#person",
  "@type": "Person",
  name: "Santiago Molina",
  url: "https://santi020k.com",
});

export const homeStructuredData = composeJsonLd(
  webSiteSchema({
    description: homeDescription,
    id: `${siteUrl}/#website`,
    inLanguage: "en",
    name: siteName,
    publisher: author,
    url: siteUrl,
  }),
  defineSchema({
    "@id": `${siteUrl}/#software`,
    "@type": "SoftwareSourceCode",
    author,
    codeRepository: repositoryUrl,
    description: homeDescription,
    image: `${siteUrl}/og/home.webp`,
    license: `${repositoryUrl}/blob/main/LICENSE`,
    name: "@santi020k/site-astro",
    programmingLanguage: "TypeScript",
    runtimePlatform: "Astro",
    sameAs: [repositoryUrl, "https://www.npmjs.com/package/@santi020k/site-astro"],
    url: siteUrl,
  }),
);

export const quickstartStructuredData = composeJsonLd(
  webPageSchema({
    description: quickstartDescription,
    id: `${siteUrl}/quickstart/#webpage`,
    inLanguage: "en",
    name: "Quickstart",
    url: `${siteUrl}/quickstart/`,
  }),
  author,
);

export const packagesStructuredData = composeJsonLd(
  webPageSchema({
    description: packagesDescription,
    id: `${siteUrl}/packages/#webpage`,
    inLanguage: "en",
    name: "Packages",
    url: `${siteUrl}/packages/`,
  }),
  author,
);

export const privacyStructuredData = composeJsonLd(
  webPageSchema({
    description: privacyDescription,
    id: `${siteUrl}/privacy/#webpage`,
    inLanguage: "en",
    name: "Privacy",
    url: `${siteUrl}/privacy/`,
  }),
  author,
);

export function packageStructuredData(pkg: SitePackageSummary) {
  const url = `${siteUrl}/packages/${pkg.slug}/`;
  return composeJsonLd(
    webPageSchema({
      description: pkg.description,
      id: `${url}#webpage`,
      inLanguage: "en",
      name: pkg.name,
      url,
    }),
    defineSchema({
      "@id": `${url}#software`,
      "@type": "SoftwareSourceCode",
      author,
      codeRepository: `${repositoryUrl}/tree/main/packages/${pkg.slug}`,
      description: pkg.description,
      license: `${repositoryUrl}/blob/main/LICENSE`,
      name: pkg.name,
      programmingLanguage: "TypeScript",
      sameAs: [`https://www.npmjs.com/package/${pkg.name}`],
      url,
      version: packageVersion,
    }),
  );
}
