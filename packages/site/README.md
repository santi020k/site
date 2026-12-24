<p align="center">
  <a href="https://site.santi020k.com/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/santi020k/site/main/docs/assets/readme/workspace-dark.svg">
      <img src="https://raw.githubusercontent.com/santi020k/site/main/docs/assets/readme/workspace-light.svg" alt="Site by santi020k — One Astro shell. Every product site." width="1200">
    </picture>
  </a>
</p>

# @santi020k/site

One npm package for Astro sites. Import the modules you use. Node.js 22.23.4 or newer is required for the build tools.

```sh
npm install @santi020k/site
```

| Import                                                                         | Use                                                      | Extra dependencies                              |
| ------------------------------------------------------------------------------ | -------------------------------------------------------- | ----------------------------------------------- |
| [@santi020k/site/astro](https://site.santi020k.com/packages/site-astro/)       | Astro integration, layouts, metadata and Markdown tables | Astro 7, Lumen UI 6 or 7 and OG 2 for the shell |
| [@santi020k/site/feedback](https://site.santi020k.com/packages/site-feedback/) | Browser feedback client and a local Vite mock            | None                                            |
| [@santi020k/site/brand](https://site.santi020k.com/packages/site-brand/)       | SVG icons, README artwork and PNG generation             | `sharp@0.35.6` for PNG output                   |
| [@santi020k/site/verify](https://site.santi020k.com/packages/site-verify/)     | Static audit, preview server and browser checks          | Playwright and axe for browser tests            |

For an existing Astro 7 project, install the layout dependencies and register the integration in your Astro config.

```sh
npm install @santi020k/lumen-astro@7 @santi020k/og@2
```

```js
import { defineConfig } from "astro/config";
import { santiSite } from "@santi020k/site/astro";

export default defineConfig({ integrations: [santiSite()] });
```

Import the document layout from `@santi020k/site/astro/components/SiteDocument.astro` and the legal layout from
`@santi020k/site/astro/components/LegalShell.astro`. The document includes the shell stylesheet.

## Upgrading from 0.8

Keep the same four imports, layout paths and theme and voter storage keys. Use visible ASCII
voter IDs. Read the board after an uncertain vote before toggling again. The verification tools
expect public assets and host configuration files to resolve inside the built site.

## Moving from standalone packages

Replace `@santi020k/site-feedback`, `@santi020k/site-brand` and `@santi020k/site-verify` with the matching
slash imports above. Local Astro builds can replace `@santi020k/site-astro` with `@santi020k/site/astro`,
including component and CSS imports. Run `npm install -D sharp@0.35.6` if you use `writeIconSet`.
Remove the old dependencies once your build and tests pass.

[Quickstart](https://site.santi020k.com/quickstart/) · [Source](https://github.com/santi020k/site) · MIT
