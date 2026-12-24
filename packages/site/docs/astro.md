# `@santi020k/site/astro`

Shared Astro integration, metadata/i18n/`llms.txt` helpers, and reusable document/legal shells built on
`@santi020k/lumen-astro` and `@santi020k/og`.

## Install

```sh
npm install @santi020k/site astro@7 @santi020k/lumen-astro@7 @santi020k/og@2
```

## `santiSite(options)`

```js
// astro.config.mjs
import { santiSite } from "@santi020k/site/astro";
import { defineConfig } from "astro/config";

export default defineConfig({
  integrations: [
    santiSite({
      // Default: true.
      lumenPhoneChunking: true,
      observatory: {
        projectSlug: "coolstead",
        // Either serve an in-memory mock of the Observatory feedback routes...
        localMock: true,
        locales: ["en", "es"],
        // ...or proxy `/api/feedback` to a running Observatory API instead.
        // apiOrigin: process.env.OBSERVATORY_API_ORIGIN ?? "http://127.0.0.1:8787",
      },
    }),
  ],
  site: "https://coolstead.santi020k.com",
});
```

- `lumenPhoneChunking` adds Rolldown `output.codeSplitting` groups that move libphonenumber's number-plan metadata
  into a `lumen-phone-metadata` chunk and, with Lumen 6, the phone flag artwork (`phone-flags.generated.js`) into a
  `lumen-phone-flags` chunk. Both are only reachable from Lumen's lazily loaded phone input, so they never join
  startup JavaScript and stay cacheable across deploys. Lumen 7 already loads each flag from its own small file, and
  the integration leaves those files alone. It relies on Vite 8's Rolldown `codeSplitting`, which is why the
  package's `astro` peer range starts at Astro 7.
- `observatory` only changes `astro dev`. `astro build`, `astro preview`, and `astro sync` get no feedback plugin and
  no proxy. When the mock or proxy is active, `astro dev` changes `trailingSlash: "always"` to
  `"ignore"` for the entire dev server. This lets requests such as `/api/feedback/projects/coolstead/config`
  reach Vite. Use `astro preview` to check the production slash policy.
  - `localMock: true` installs `createLocalFeedbackVitePlugin` from `@santi020k/site/feedback`, which mirrors
    `/api/feedback/projects/<projectSlug>/*` in memory (optional `seedItems`, `locales`).
  - Otherwise `apiOrigin` proxies `/api/feedback` (and nothing else under `/api`) to that origin.
  - `projectSlug` must match `^[a-z0-9-]{2,64}$`; an invalid slug throws when the config loads.

## Components

```astro
---
import SiteDocument from "@santi020k/site/astro/components/SiteDocument.astro";
import LegalShell from "@santi020k/site/astro/components/LegalShell.astro";
import routeManifest from "../../public/og/manifest.json";
import { site } from "../lib/seo"; // a @santi020k/og SiteMetadataOptions object, e.g. defineSite(...).options
---

<SiteDocument
  page={{ description: "How we handle your data.", pathname: "/privacy/", title: "Privacy" }}
  routeManifest={routeManifest}
  site={site}
  siteName="Coolstead"
  themeStorageKey="coolstead-theme"
>
  <SiteHeader slot="header" />
  <LegalShell effectiveDate="2026-12-18" summary="What we collect and why." title="Privacy policy">
    <p>…</p>
  </LegalShell>
  <SiteFooter slot="footer" />
</SiteDocument>
```

`SiteDocument.astro` renders the full `<html>` document: Lumen styles and runtime, `@santi020k/og` `MetadataHead`, a
no-flash theme script keyed by `themeStorageKey`, skip link, `<main id="main-content">`, back-to-top, and these head
links, so ship the files in `public/`: `/favicon.svg`, `/apple-touch-icon.png`, `/mask-icon.svg`
(see `@santi020k/site/brand`), and `/site.webmanifest`.

| Prop                                                 | Default                         | Notes                                                                                            |
| ---------------------------------------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------ |
| `page`                                               | required                        | `PageMetadata` from `@santi020k/og/metadata`.                                                    |
| `site`                                               | required                        | `SiteMetadataOptions` from `@santi020k/og/metadata`.                                             |
| `siteName`                                           | required                        | `application-name`.                                                                              |
| `themeStorageKey`                                    | required                        | `localStorage` key holding `"light"` or `"dark"`.                                                |
| `routeManifest`                                      | none                            | `@santi020k/og` route manifest; its primary image replaces the page (or site default) image URL. |
| `alternates`                                         | `[]`                            | `LocaleAlternate[]`, e.g. from `buildLocaleAlternates`.                                          |
| `structuredData`                                     | none                            | Extra JSON-LD document.                                                                          |
| `lang`                                               | `"en"`                          | `<html lang>`.                                                                                   |
| `maskIconColor`, `themeColorLight`, `themeColorDark` | `#1b1a4b`, `#f5f5fa`, `#0e0e20` | Browser chrome colors.                                                                           |

Slots: `head`, `header`, default (inside `<main>`), `footer`.

`LegalShell.astro` props: `title`, `summary`, `effectiveDate` (required), plus `eyebrow` (`"Legal"`), `contactEmail`,
`contactHref`, and `contactLabel` (`"Contact support"`). External contact links open with `rel="noopener noreferrer"`.

The document accepts `head`, `header`, default content and `footer` slots. The skip link moves
keyboard focus to `#main-content`. The shell respects the reduced motion preference when scrolling.
Use `--site-width` and `--site-gutter` on your site to adjust the main column. The back-to-top button floats in the
bottom corner after the reader scrolls 640 pixels. Style `.ui-back-to-top` in your own stylesheet to move it.

`SiteDocument.astro` imports `@santi020k/site/astro/styles/shell.css`, which also styles `LegalShell`. Import that
stylesheet yourself when using `LegalShell` inside a different layout.

## Lumen 6 and Lumen 7

The document shell works with `@santi020k/lumen-astro` 6 and 7, and the packed package is built against both before
each release. To move to Lumen 7, update every `@santi020k/lumen-*` package together:

```sh
npm install @santi020k/site@latest @santi020k/lumen-astro@7
```

- The layouts, their props and slots, and the shell stylesheet stay the same. Follow the
  [Lumen migration guide](https://github.com/santi020k/lumen/blob/main/docs/migrating-v6-to-v7.md) for icon and phone
  helpers that your own code imports from `@santi020k/lumen-core`.
- `SiteDocument.astro` already mounts Lumen's `UIPrimitives`. If `lumen doctor` reports `astro-runtime-missing` for a
  site that uses the layout, don't add a second one.
- Lumen 7 adds about 260 flag files, such as `_astro/co.generated.<hash>.js`, to every build. A page downloads one only
  when it shows that flag. If a service worker has a precache list of everything in `_astro`, exclude
  `_astro/??.generated.*.js`.

## Metadata helpers

```ts
import { buildLocaleAlternates, renderLlmsTxt, renderRobotsTxt, resolveManifestOgImage } from "@santi020k/site/astro";

resolveManifestOgImage(manifest, "/quickstart/", "https://site.santi020k.com");
// "https://site.santi020k.com/og/quickstart.webp?v=…" (primary image; trailing slashes ignored)

buildLocaleAlternates({ defaultLocale: "en", locales: ["en", "es"], pathname: "/privacy/", siteUrl });
// en -> /privacy/, es -> /es/privacy/, x-default -> /privacy/

renderLlmsTxt({ name, summary, siteUrl, sections: [{ title: "Docs", links: [{ title, href, description }] }] });
// llms.txt format (https://llmstxt.org/) with absolute links; `description` is optional

renderRobotsTxt("https://site.santi020k.com", ["/admin/"]);
// Allow all, Disallow /admin/, Sitemap: https://site.santi020k.com/sitemap-index.xml
```

## Markdown tables: `scrollableTables(options?)`

A [Sätteri](https://docs.astro.build/en/reference/configuration-reference/#markdownprocessor) hast plugin, Astro 7's
default Markdown processor, that wraps every table in a labelled, keyboard-focusable scroll region. Wide tables then
scroll sideways on phones instead of overflowing the page, and keyboard users can still reach them, which axe-core's
`scrollable-region-focusable` rule requires.

```js
// astro.config.mjs
import { satteri } from "@astrojs/markdown-satteri";
import { scrollableTables } from "@santi020k/site/astro";

export default defineConfig({
  // A factory, so every document starts a fresh count.
  markdown: { processor: satteri({ hastPlugins: [() => scrollableTables()] }) },
});
```

`SiteDocument.astro` includes the horizontal scrolling and keyboard focus styles. For a custom layout, import
`@santi020k/site/astro/styles/shell.css` or set `overflow-x: auto` on `.table-scroll` and style its focus outline.

When migrating a guide, remove `display: block` and `overflow-x: auto` from the table itself. Those rules can
trap scrolling inside the table while focus stays on its wrapper. In a narrow viewport, tab to a wide table and
press the right arrow. The contents should move sideways while the rest of the page stays still.

Each table becomes `<div class="table-scroll" role="region" tabindex="0" aria-label="…">`. The label is the text of
the nearest heading above it plus `(table)`, then `(table 2)` for a second table under the same heading text,
even if that heading repeats in a later section. Tables before the first heading use `Table <n>`. A custom
`label` receives `{ heading, index, indexUnderHeading }` and must return unique names.
