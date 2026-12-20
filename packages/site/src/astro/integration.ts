import type { AstroIntegration } from "astro";
import { createLocalFeedbackVitePlugin, type LocalFeedbackSeedItem } from "../feedback/index.js";

export interface SantiSiteIntegrationOptions {
  /**
   * Split Lumen's lazily loaded phone-control flag artwork (`lumen-phone-flags`) and libphonenumber
   * number-plan metadata (`lumen-phone-metadata`) into their own cacheable chunks. Requires Astro 7 (Vite 8/Rolldown).
   */
  lumenPhoneChunking?: boolean;
  /**
   * Local Observatory feedback wiring for `astro dev` only; builds and previews are never affected.
   * `localMock` serves an in-memory copy of the `/api/feedback/projects/:slug/*` routes, otherwise
   * `apiOrigin` proxies `/api/feedback` to a running Observatory API (e.g. `http://127.0.0.1:8787`).
   */
  observatory?: {
    apiOrigin?: string;
    localMock?: boolean;
    /** Locales accepted by the local mock. Defaults to `["en"]`. */
    locales?: readonly string[];
    projectSlug: string;
    seedItems?: readonly LocalFeedbackSeedItem[];
  };
}

// Same patterns as quality/cult-archive (`lumen-phone-flags`) and between-contractions (`phone-metadata`):
// both modules are only reachable from Lumen's lazily imported phone-input chunk, so neither joins startup JS.
const LUMEN_PHONE_CHUNK_GROUPS = [
  { name: "lumen-phone-flags", test: /phone-flags\.generated\.js$/u },
  { name: "lumen-phone-metadata", test: /libphonenumber-js[/\\]metadata\./u },
] as const;

export function santiSite(options: SantiSiteIntegrationOptions = {}): AstroIntegration {
  const enablePhoneChunking = options.lumenPhoneChunking ?? true;
  const observatory = options.observatory;
  const mockPlugin = observatory?.localMock
    ? createLocalFeedbackVitePlugin({
        projectSlug: observatory.projectSlug,
        ...(observatory.locales ? { locales: observatory.locales } : {}),
        ...(observatory.seedItems ? { seedItems: observatory.seedItems } : {}),
      })
    : undefined;

  return {
    hooks: {
      "astro:config:setup": ({ command, config, updateConfig }) => {
        const isDev = command === "dev";
        const plugins = isDev && mockPlugin ? [mockPlugin] : [];
        const proxyTarget = isDev && !mockPlugin ? observatory?.apiOrigin : undefined;

        // Astro checks slashes before Vite can serve feedback routes.
        const relaxTrailingSlash = (plugins.length > 0 || proxyTarget) && config.trailingSlash === "always";
        updateConfig({
          ...(relaxTrailingSlash ? { trailingSlash: "ignore" as const } : {}),
          vite: {
            ...(enablePhoneChunking
              ? {
                  build: {
                    rolldownOptions: {
                      output: {
                        codeSplitting: {
                          groups: LUMEN_PHONE_CHUNK_GROUPS.map((group) => ({ ...group })),
                        },
                      },
                    },
                  },
                }
              : {}),
            ...(plugins.length > 0 ? { plugins: plugins as never } : {}),
            ...(proxyTarget ? { server: { proxy: { "/api/feedback": proxyTarget } } } : {}),
          },
        });
      },
    },
    name: "@santi020k/site/astro",
  };
}
