import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";
import type { AstroIntegration } from "astro";
import { markdownToHtml } from "satteri";
import {
  buildLocaleAlternates,
  normalizePathname,
  renderLlmsTxt,
  renderRobotsTxt,
  resolveManifestOgImage,
  santiSite,
  scrollableTables,
} from "../src/astro/index.js";

type Command = "build" | "dev" | "preview" | "sync";

interface CapturedVite {
  build?: {
    rolldownOptions?: { output?: { codeSplitting?: { groups?: { name: string; test: RegExp }[] } } };
  };
  plugins?: { apply?: string; configureServer?: unknown; name: string }[];
  server?: { proxy?: Record<string, string> };
}

type SlashPolicy = "always" | "ignore" | "never";

interface CapturedSetup {
  trailingSlash?: SlashPolicy;
  vite?: CapturedVite;
}

function runConfig(
  integration: AstroIntegration,
  command: Command,
  trailingSlash: SlashPolicy = "ignore",
): CapturedSetup {
  const setup = integration.hooks["astro:config:setup"];
  assert.ok(setup);
  const captured: CapturedSetup[] = [];
  void setup({
    command,
    config: { trailingSlash },
    updateConfig: (config: CapturedSetup) => {
      captured.push(config);
      return config;
    },
  } as never);
  assert.equal(captured.length, 1);
  return captured[0] ?? {};
}

function runSetup(integration: AstroIntegration, command: Command): CapturedVite {
  return runConfig(integration, command).vite ?? {};
}

// The package root, from `dist-test/tests/*.test.js`.
const packageRoot = new URL("../../", import.meta.url);

describe("santiSite integration", () => {
  it("adds the local feedback mock only for astro dev", () => {
    const integration = santiSite({ observatory: { localMock: true, projectSlug: "coolstead" } });
    assert.equal(integration.name, "@santi020k/site/astro");

    const dev = runSetup(integration, "dev");
    assert.equal(dev.plugins?.length, 1);
    assert.equal(dev.plugins?.[0]?.name, "santi-site-local-feedback:coolstead");
    assert.equal(dev.plugins?.[0]?.apply, "serve");
    assert.equal(dev.server, undefined, "mock and proxy are mutually exclusive");

    for (const command of ["build", "preview", "sync"] as const) {
      const config = runSetup(integration, command);
      assert.equal(config.plugins, undefined, `no feedback plugin during astro ${command}`);
      assert.equal(config.server, undefined, `no proxy during astro ${command}`);
    }
  });

  it("proxies only /api/feedback to the Observatory API, and only in dev", () => {
    const integration = santiSite({
      observatory: { apiOrigin: "http://127.0.0.1:8787", projectSlug: "between-contractions" },
    });
    assert.deepEqual(runSetup(integration, "dev").server, { proxy: { "/api/feedback": "http://127.0.0.1:8787" } });
    assert.equal(runSetup(integration, "dev").plugins, undefined);
    assert.equal(runSetup(integration, "build").server, undefined);
  });

  it("allows feedback routes without a trailing slash only when serving a mock or proxy in dev", () => {
    const projectSlug = "between-contractions";
    for (const observatory of [
      { localMock: true, projectSlug },
      { apiOrigin: "http://127.0.0.1:8787", projectSlug },
    ]) {
      const integration = santiSite({ observatory });
      assert.equal(runConfig(integration, "dev", "always").trailingSlash, "ignore");
      for (const command of ["build", "preview", "sync"] as const) {
        assert.equal(runConfig(integration, command, "always").trailingSlash, undefined);
      }
      for (const policy of ["ignore", "never"] as const) {
        assert.equal(runConfig(integration, "dev", policy).trailingSlash, undefined);
      }
    }
    assert.equal(runConfig(santiSite(), "dev", "always").trailingSlash, undefined);
    assert.equal(runConfig(santiSite({ observatory: { projectSlug } }), "dev", "always").trailingSlash, undefined);
  });

  it("rejects invalid Observatory slugs at configuration time", () => {
    assert.throws(() => santiSite({ observatory: { localMock: true, projectSlug: "../etc" } }), /Invalid Observatory/u);
  });

  it("splits Lumen phone flags and libphonenumber metadata into dedicated Rolldown chunks", () => {
    const build = runSetup(santiSite(), "build");
    const groups = build.build?.rolldownOptions?.output?.codeSplitting?.groups ?? [];
    assert.deepEqual(
      groups.map((group) => group.name),
      ["lumen-phone-flags", "lumen-phone-metadata"],
    );
    const [flags, metadata] = groups;
    assert.ok(flags && metadata);

    const flagsModule =
      "/repo/node_modules/.pnpm/@santi020k+lumen-core@6.1.0/node_modules/@santi020k/lumen-core/dist/phone-flags.generated.js";
    const metadataModule =
      "/repo/node_modules/.pnpm/libphonenumber-js@1.13.19/node_modules/libphonenumber-js/metadata.max.json.js";
    const windowsMetadata = "C:\\repo\\node_modules\\libphonenumber-js\\metadata.min.json.js";
    // Lumen 7 loads one module per flag. Grouping them would download every flag to show one.
    const flagOnDemand = "/repo/node_modules/@santi020k/lumen-core/dist/phone-flags/co.generated.js";
    const flagLoaders = "/repo/node_modules/@santi020k/lumen-core/dist/phone-flag-loaders.generated.js";
    const phoneInput = "/repo/node_modules/@santi020k/lumen-core/dist/phone.js";
    const parser = "/repo/node_modules/libphonenumber-js/es6/AsYouType.js";

    assert.ok(flags.test.test(flagsModule));
    assert.ok(!flags.test.test(`${flagsModule}.map`));
    assert.ok(metadata.test.test(metadataModule));
    assert.ok(metadata.test.test(windowsMetadata));
    for (const unrelated of [flagOnDemand, flagLoaders, phoneInput, parser]) {
      assert.ok(!flags.test.test(unrelated) && !metadata.test.test(unrelated), unrelated);
    }

    const disabled = runSetup(santiSite({ lumenPhoneChunking: false }), "build");
    assert.equal(disabled.build, undefined);
  });
});

describe("metadata helpers", () => {
  it("normalizes pathnames and resolves OG manifest URLs", () => {
    assert.equal(normalizePathname("/quickstart/"), "/quickstart");
    assert.equal(normalizePathname("/"), "/");

    const manifest = {
      routes: {
        "/quickstart": {
          images: [{ url: "/og/quickstart-secondary.webp" }, { primary: true, url: "/og/quickstart.webp?v=1" }],
          pathname: "/quickstart",
        },
      },
    };
    assert.equal(
      resolveManifestOgImage(manifest, "/quickstart/", new URL("https://site.santi020k.com")),
      "https://site.santi020k.com/og/quickstart.webp?v=1",
    );
    assert.equal(resolveManifestOgImage(manifest, "/missing/", "https://site.santi020k.com"), undefined);
  });

  it("builds hreflang alternates with an x-default entry", () => {
    assert.deepEqual(
      buildLocaleAlternates({
        defaultLocale: "en",
        locales: ["en", "es"],
        pathname: "/privacy/",
        siteUrl: "https://coolstead.santi020k.com/",
      }),
      [
        { href: "https://coolstead.santi020k.com/privacy/", hreflang: "en" },
        { href: "https://coolstead.santi020k.com/es/privacy/", hreflang: "es" },
        { href: "https://coolstead.santi020k.com/privacy/", hreflang: "x-default" },
      ],
    );
  });

  it("renders spec-shaped llms.txt and robots.txt", () => {
    const llms = renderLlmsTxt({
      name: "Site by santi020k",
      sections: [
        {
          links: [
            { description: "Install\nguide", href: "/quickstart/", title: "Quickstart" },
            { href: "packages/", title: "Packages" },
          ],
          title: "Documentation",
        },
      ],
      siteUrl: "https://site.santi020k.com",
      summary: "Shared Astro shell\nfor Santiago-owned sites.",
    });
    assert.equal(
      llms,
      [
        "# Site by santi020k",
        "",
        "> Shared Astro shell for Santiago-owned sites.",
        "",
        "## Documentation",
        "",
        "- [Quickstart](https://site.santi020k.com/quickstart/): Install guide",
        "- [Packages](https://site.santi020k.com/packages/)",
        "",
      ].join("\n"),
    );

    assert.equal(
      renderRobotsTxt("https://site.santi020k.com/", ["/admin/"]),
      "User-agent: *\nAllow: /\nDisallow: /admin/\n\nSitemap: https://site.santi020k.com/sitemap-index.xml\n",
    );
    assert.match(
      renderRobotsTxt("https://example.com/docs"),
      /Sitemap: https:\/\/example\.com\/docs\/sitemap-index\.xml/u,
    );
  });
});

describe("package contract", () => {
  const manifest = JSON.parse(readFileSync(new URL("package.json", packageRoot), "utf8")) as {
    exports: Record<string, unknown>;
    files: string[];
  };

  it("exports every component and stylesheet path consumers import", () => {
    for (const subpath of ["./components/SiteDocument.astro", "./components/LegalShell.astro", "./styles/shell.css"]) {
      assert.equal(manifest.exports[`./astro/${subpath.slice(2)}`], subpath, `${subpath} is exported`);
      assert.ok(existsSync(new URL(subpath, packageRoot)), `${subpath} exists`);
    }
    for (const directory of ["components", "dist", "styles"]) {
      assert.ok(manifest.files.includes(directory), `${directory} ships in the npm tarball`);
    }
  });

  it("only uses relative imports in components that resolve inside published files", () => {
    const componentsDir = new URL("components/", packageRoot);
    for (const file of readdirSync(componentsDir).filter((name) => name.endsWith(".astro"))) {
      const source = readFileSync(new URL(file, componentsDir), "utf8");
      for (const match of source.matchAll(/(?:import|from)\s+["'](\.{1,2}\/[^"']+)["']/gu)) {
        const specifier = match[1] ?? "";
        const target = new URL(specifier, componentsDir);
        const relative = target.href.slice(packageRoot.href.length);
        const topLevel = relative.split("/")[0] ?? "";
        assert.ok(manifest.files.includes(topLevel), `${file} imports ${specifier} from published "${topLevel}"`);
        // `dist` is compiled from `src` by tsconfig.build.json, so check the source counterpart.
        const onDisk = relative.startsWith("dist/")
          ? new URL(relative.replace(/^dist\//u, "src/").replace(/\.js$/u, ".ts"), packageRoot)
          : target;
        assert.ok(existsSync(onDisk), `${file} import ${specifier} resolves`);
      }
    }
  });
});

describe("scrollableTables", () => {
  const markdown = [
    "Intro without a heading.",
    "",
    "| a |",
    "| - |",
    "| 1 |",
    "",
    "## Rate-limit `stores`",
    "",
    "| b |",
    "| - |",
    "| 2 |",
    "",
    "| c |",
    "| - |",
    "| 3 |",
    "",
  ].join("\n");

  it("wraps each table in a focusable region named after its heading, with unique names", async () => {
    const { html } = await markdownToHtml(markdown, { features: { gfm: true }, hastPlugins: [scrollableTables()] });
    const regions = Array.from(html.matchAll(/<div ([^>]*)><table>/gu), (match) => match[1]);
    assert.deepEqual(regions, [
      'aria-label="Table 1" class="table-scroll" role="region" tabindex="0"',
      'aria-label="Rate-limit stores (table)" class="table-scroll" role="region" tabindex="0"',
      'aria-label="Rate-limit stores (table 2)" class="table-scroll" role="region" tabindex="0"',
    ]);
    assert.equal(html.match(/<\/table><\/div>/gu)?.length, 3);
  });

  it("accepts a custom label", async () => {
    const plugin = scrollableTables({ label: ({ heading, index }) => `${heading ?? "Data"} ${index}` });
    const { html } = await markdownToHtml(markdown, { features: { gfm: true }, hastPlugins: [plugin] });
    assert.deepEqual(
      Array.from(html.matchAll(/aria-label="([^"]*)"/gu), (match) => match[1]),
      ["Data 1", "Rate-limit stores 2", "Rate-limit stores 3"],
    );
  });

  it("distinguishes repeated section names even when subsequent headings use different markup", async () => {
    const source = `${markdown}\n## Examples\n\n## Rate-limit  stores\n\n| d |\n| - |\n| 4 |\n`;
    const { html } = await markdownToHtml(source, { features: { gfm: true }, hastPlugins: [scrollableTables()] });
    assert.deepEqual(
      Array.from(html.matchAll(/aria-label="([^"]*)"/gu), (match) => match[1]),
      ["Table 1", "Rate-limit stores (table)", "Rate-limit stores (table 2)", "Rate-limit stores (table 3)"],
    );
  });
});
