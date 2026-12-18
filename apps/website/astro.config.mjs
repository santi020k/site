import sitemap from "@astrojs/sitemap";
import { santiSite } from "@santi020k/site-astro";
import { defineConfig } from "astro/config";

export default defineConfig({
  integrations: [
    sitemap(),
    santiSite({
      observatory: {
        localMock: true,
        projectSlug: "site",
      },
    }),
  ],
  output: "static",
  site: "https://site.santi020k.com",
  trailingSlash: "always",
});
