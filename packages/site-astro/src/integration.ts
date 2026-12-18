import { createLocalFeedbackVitePlugin, type PublicFeedbackItem } from "@santi020k/site-feedback";
import type { AstroIntegration } from "astro";

export interface SantiSiteIntegrationOptions {
  /** Split Lumen's optional lazy phone-control artwork and libphonenumber metadata out of startup bundles. */
  lumenPhoneChunking?: boolean;
  /** Configure local Observatory feedback mocking or dev API proxying for a product slug. */
  observatory?: {
    apiOrigin?: string;
    localMock?: boolean;
    projectSlug: string;
    seedItems?: readonly PublicFeedbackItem[];
  };
}

export function santiSite(options: SantiSiteIntegrationOptions = {}): AstroIntegration {
  const enablePhoneChunking = options.lumenPhoneChunking ?? true;

  return {
    hooks: {
      "astro:config:setup": ({ updateConfig }) => {
        const plugins: unknown[] = [];
        if (options.observatory?.localMock) {
          plugins.push(
            createLocalFeedbackVitePlugin({
              projectSlug: options.observatory.projectSlug,
              ...(options.observatory.seedItems ? { seedItems: options.observatory.seedItems } : {}),
            }),
          );
        }

        const proxy =
          options.observatory?.apiOrigin && !options.observatory.localMock
            ? { "/api": options.observatory.apiOrigin }
            : undefined;

        updateConfig({
          vite: {
            ...(enablePhoneChunking
              ? {
                  build: {
                    rolldownOptions: {
                      output: {
                        codeSplitting: {
                          groups: [
                            { name: "lumen-phone-flags", test: /phone-flags\.generated\.js$/u },
                            { name: "lumen-phone-metadata", test: /libphonenumber-js[/\\]metadata\./u },
                          ],
                        },
                      },
                    },
                  },
                }
              : {}),
            ...(plugins.length > 0 ? { plugins: plugins as never } : {}),
            ...(proxy ? { server: { proxy } } : {}),
          },
        });
      },
    },
    name: "@santi020k/site-astro",
  };
}
