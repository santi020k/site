// tilde: ignore fsecret
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { request as httpRequest, type Server } from "node:http";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { auditBuiltSite, createStaticPreviewServer } from "../src/verify/index.js";

const SITE = "https://demo.santi020k.com";

function page(options: {
  body?: string;
  canonical?: string | null;
  extraHead?: string;
  lang?: string | null;
  robots?: string;
  title?: string;
}): string {
  const canonical =
    options.canonical === null ? "" : `<link href="${options.canonical ?? `${SITE}/`}" rel="canonical">`;
  const lang = options.lang === null ? "" : ` lang="${options.lang ?? "en"}"`;
  return `<!doctype html><html${lang}><head>
    <meta charset="utf-8">
    <title>${options.title ?? "Home"}</title>
    <meta content="Demo site &amp; friends" name="description">
    ${canonical}
    <link rel="apple-touch-icon" href="/apple-touch-icon.png" sizes="180x180">
    <meta content="${SITE}/og/home.webp?v=1&amp;w=1200" property="og:image">
    <meta property="og:image:alt" content="Demo">
    ${options.robots ? `<meta name="robots" content="${options.robots}">` : ""}
    ${options.extraHead ?? ""}
  </head><body>${options.body ?? "<h1>Demo</h1>"}</body></html>`;
}

async function withDist(files: Record<string, string>, run: (dir: string) => Promise<void>): Promise<void> {
  const dir = await mkdtemp(path.join(os.tmpdir(), "site-verify-"));
  try {
    await writeFile(path.join(dir, "robots.txt"), "User-agent: *\nAllow: /\n");
    await writeFile(path.join(dir, "sitemap-index.xml"), "<sitemapindex />");
    for (const [name, content] of Object.entries(files)) {
      await mkdir(path.dirname(path.join(dir, name)), { recursive: true });
      await writeFile(path.join(dir, name), content);
    }
    await run(dir);
  } finally {
    await rm(dir, { force: true, recursive: true });
  }
}

async function codesFor(dir: string, routes: readonly string[]): Promise<string[]> {
  // These fixtures cover page metadata; link and sitemap checks have their own tests.
  const result = await auditBuiltSite({
    checkLinks: false,
    checkSitemapCoverage: false,
    distDir: dir,
    requiredRoutes: routes,
    siteUrl: SITE,
  });
  assert.equal(result.ok, result.findings.length === 0);
  return result.findings.map((finding) => `${finding.route} ${finding.code}`).sort();
}

describe("auditBuiltSite", () => {
  it("passes valid pages regardless of attribute order, inline SVG titles, scripts, and comments", async () => {
    await withDist(
      {
        "404.html": page({
          canonical: null,
          robots: "noindex, nofollow",
          title: "Not found",
        }),
        "blog/404-errors/index.html": page({ canonical: `${SITE}/blog/404-errors/`, title: "404 errors explained" }),
        "index.html": page({
          body: `<h1>Demo</h1>
            <svg><title>Icon</title><use href="#mark"></use></svg>
            <!-- <h1>commented</h1> <a target="_blank" href="x"> -->
            <script>document.body.insertAdjacentHTML("beforeend", '<h1 id="dup">x</h1><h1 id="dup">y</h1>');</script>
            <template><h2 id="row">Row</h2></template><template><h2 id="row">Row</h2></template>
            <a href="https://example.com" rel="external noreferrer noopener" target=_blank>Ext</a>`,
          extraHead: `<script type="application/ld+json">{"og:image":"<title></title>"}</script>`,
        }),
        "llms.txt": "# Demo\n",
        "quickstart.html": page({ canonical: `${SITE}/quickstart` }),
        "thanks/index.html": page({ canonical: null, robots: "noindex", title: "Thanks" }),
      },
      async (dir) => {
        const result = await auditBuiltSite({
          checkLinks: false,
          checkSitemapCoverage: false,
          distDir: dir,
          requireLlmsTxt: true,
          requiredRoutes: ["/", "/404.html", "/blog/404-errors/", "/quickstart/", "/thanks/"],
          siteUrl: SITE,
        });
        assert.deepEqual(result.findings, []);
        assert.equal(result.ok, true);
        assert.equal(result.checkedRoutes, 5);
      },
    );
  });

  it("reports real metadata, structure, and link problems", async () => {
    await withDist(
      {
        "404.html": page({ canonical: null, title: "Not found" }),
        "bad/index.html": `<html><head><title>  </title><meta name="description" content=""></head>
          <body><a href="https://example.com" target="_BLANK" rel="noopener">Unsafe</a></body></html>`,
        "blog/404-errors/index.html": page({ canonical: null }),
        "dupes/index.html": page({
          body: `<h1 id="a">One</h1><h1>Two</h1><p id="a">x</p>`,
          canonical: `${SITE}/dupes/`,
          extraHead: `<title>Second</title><link rel="canonical" href="${SITE}/other/">`,
        }),
        "relative/index.html": page({
          canonical: "/relative/",
          extraHead: "",
        }).replace(`${SITE}/og/home.webp?v=1&amp;w=1200`, "/og/home.webp"),
        "wrong/index.html": page({ canonical: "https://evil.example/wrong/", lang: null }),
      },
      async (dir) => {
        assert.deepEqual(
          await codesFor(dir, [
            "/404.html",
            "/bad/",
            "/blog/404-errors/",
            "/dupes/",
            "/missing/",
            "/relative/",
            "/wrong/",
          ]),
          [
            "/404.html 404-missing-noindex",
            "/bad/ invalid-h1-count",
            "/bad/ missing-apple-touch-icon",
            "/bad/ missing-canonical",
            "/bad/ missing-description",
            "/bad/ missing-lang",
            "/bad/ missing-og-image",
            "/bad/ missing-title",
            "/bad/ unsafe-blank-link",
            "/blog/404-errors/ missing-canonical",
            "/dupes/ duplicate-canonical",
            "/dupes/ duplicate-id",
            "/dupes/ duplicate-title",
            "/dupes/ invalid-h1-count",
            "/missing/ missing-route-html",
            "/relative/ invalid-canonical",
            "/relative/ invalid-og-image",
            "/wrong/ canonical-mismatch",
            "/wrong/ missing-lang",
          ].sort(),
        );
      },
    );
  });

  it("flags missing site artifacts and routes that escape distDir", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "site-verify-empty-"));
    try {
      const result = await auditBuiltSite({
        distDir: dir,
        requireLlmsTxt: true,
        requiredRoutes: ["/../outside/"],
        siteUrl: SITE,
      });
      assert.deepEqual(result.findings.map((finding) => finding.code).sort(), [
        "invalid-route",
        "missing-llms-txt",
        "missing-robots-txt",
        "missing-sitemap",
      ]);
      const relaxed = await auditBuiltSite({
        distDir: dir,
        requireRobotsTxt: false,
        requireSitemap: false,
        requiredRoutes: [],
        siteUrl: SITE,
      });
      assert.equal(relaxed.ok, true);
    } finally {
      await rm(dir, { force: true, recursive: true });
    }
  });

  it("uses the same file boundaries in audits and previews", async () => {
    await withDist({ "index.html": page({}) }, async (dir) => {
      const root = path.join(dir, "build");
      await mkdir(root);
      await writeFile(path.join(dir, "rules"), "/*\n  X-Outside: ignored\n");
      await writeFile(path.join(root, "_redirects"), "/ /destination 301");
      await symlink("../rules", path.join(root, "_headers"));
      await symlink("../index.html", path.join(root, "outside.html"));
      await symlink("_redirects", path.join(root, "alias.txt"));
      await writeFile(path.join(root, "index.html"), page({ body: '<h1>Home</h1><a href="/alias.txt">Alias</a>' }));
      const audit = await auditBuiltSite({
        distDir: root,
        requiredRoutes: ["/", "/outside"],
        siteUrl: SITE,
        requireRobotsTxt: false,
        requireSitemap: false,
      });
      assert.ok(audit.findings.some(({ code, route }) => code === "missing-route-html" && route === "/outside"));
      assert.ok(audit.findings.some(({ message }) => message.includes("alias.txt")));
      const preview = createStaticPreviewServer(root);
      try {
        await new Promise<void>((resolve) => preview.listen(0, "127.0.0.1", resolve));
        const address = preview.address();
        assert.ok(address && typeof address === "object");
        assert.equal((await rawGet(address.port, "/alias.txt")).status, 404);
        assert.equal((await rawGet(address.port, "/")).headers["x-outside"], undefined);
      } finally {
        preview.close();
      }
    });
  });

  it("reports _headers lines Cloudflare would skip", async () => {
    await withDist(
      {
        _headers: "/*\n  X-Frame-Options: DENY\n  Content-Security-Policy default-src 'self'\n",
        "index.html": page({}),
      },
      async (dir) => {
        const result = await auditBuiltSite({
          checkLinks: false,
          checkSitemapCoverage: false,
          distDir: dir,
          requiredRoutes: ["/"],
          siteUrl: SITE,
        });
        assert.deepEqual(result.findings, [
          {
            code: "invalid-headers-file",
            message: "Line 3: Expected `Name: value` or `! Name`",
            route: "/_headers",
          },
        ]);
      },
    );
  });

  it("resolves canonical expectations under a siteUrl base path", async () => {
    await withDist({ "guide/index.html": page({ canonical: `${SITE}/docs/guide/` }) }, async (dir) => {
      const result = await auditBuiltSite({
        checkSitemapCoverage: false,
        distDir: dir,
        requiredRoutes: ["/guide/"],
        siteUrl: `${SITE}/docs`,
      });
      assert.deepEqual(result.findings, []);
    });
  });

  it("checks internal links, fragments, assets, and image alt text without fetching external URLs", async () => {
    const links = [
      "/guide/",
      "/guide/#install",
      "guide",
      `${SITE}/guide/`,
      "/quickstart",
      "/files/report.pdf",
      "#top",
      "#local",
      "?tab=npm",
      "https://example.com/missing/",
      "mailto:hello@example.com",
      "/gone/",
      "/gone/",
      "/guide/#missing",
      "#nope",
      "/%2e%2e/outside.html",
      "/%E0%A4%A",
    ];
    await withDist(
      {
        "apple-touch-icon.png": "png",
        "files/report.pdf": "%PDF-1.7",
        "guide/index.html": page({ body: `<h1>Guide</h1><h2 id="install">Install</h2>`, canonical: `${SITE}/guide/` }),
        "index.html": page({
          body: `<h1 id="local">Demo</h1>
            ${links.map((href) => `<a href="${href}">link</a>`).join("")}
            <img src="/logo.png">
            <img src="/logo.png" alt="" aria-hidden="true">
            <img src="/missing.png" alt="">`,
        }),
        "logo.png": "png",
        "quickstart.html": page({ canonical: `${SITE}/quickstart` }),
      },
      async (dir) => {
        const result = await auditBuiltSite({
          checkSitemapCoverage: false,
          distDir: dir,
          requiredRoutes: ["/"],
          siteUrl: SITE,
        });
        assert.deepEqual(
          result.findings.map(({ code, message }) => `${code}: ${message}`),
          [
            'missing-image-alt: Image /logo.png has no alt attribute; use alt="" if it is decorative',
            "broken-link: Link /gone/ does not match a file in the dist directory",
            "broken-fragment: Link /guide/#missing points to an id that is not on the target page",
            "broken-fragment: Link #nope points to an id that is not on this page",
            "broken-link: Link /%2e%2e/outside.html does not match a file in the dist directory",
            "invalid-link: Reference /%E0%A4%A is not a valid URL",
            "missing-asset: Asset /missing.png does not match a file in the dist directory",
          ],
        );
      },
    );
  });

  it("reports indexable pages missing from the sitemap and noindex pages listed in it", async () => {
    await withDist(
      {
        "404.html": page({ canonical: null, robots: "noindex", title: "Not found" }),
        "guide/index.html": page({ canonical: `${SITE}/guide/` }),
        "index.html": page({}),
        "sitemap-0.xml": `<?xml version="1.0"?><urlset><url><loc>${SITE}/</loc></url><url><loc> ${SITE}/thanks/ </loc></url></urlset>`,
        "sitemap-index.xml": `<?xml version="1.0"?><sitemapindex><sitemap><loc>${SITE}/sitemap-0.xml</loc></sitemap></sitemapindex>`,
        "thanks/index.html": page({ canonical: null, robots: "noindex", title: "Thanks" }),
      },
      async (dir) => {
        const result = await auditBuiltSite({
          checkLinks: false,
          distDir: dir,
          requiredRoutes: ["/", "/404.html", "/guide/", "/thanks/"],
          siteUrl: SITE,
        });
        assert.deepEqual(
          result.findings.map(({ code, route }) => `${route} ${code}`),
          ["/guide/ missing-from-sitemap", "/thanks/ noindex-in-sitemap"],
        );
      },
    );
  });
});

/** Raw request so traversal payloads reach the server without client-side URL normalization. */
function rawGet(
  port: number,
  target: string,
  method = "GET",
): Promise<{ body: string; headers: Record<string, unknown>; status: number }> {
  return new Promise((resolve, reject) => {
    const req = httpRequest({ host: "127.0.0.1", method, path: target, port }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (chunk: Buffer) => chunks.push(chunk));
      res.on("end", () =>
        resolve({ body: Buffer.concat(chunks).toString("utf8"), headers: res.headers, status: res.statusCode ?? 0 }),
      );
    });
    req.on("error", reject);
    req.end();
  });
}

describe("createStaticPreviewServer", () => {
  let base: string;
  let root: string;
  let server: Server;
  let port: number;

  before(async () => {
    base = await mkdtemp(path.join(os.tmpdir(), "site-preview-"));
    root = path.join(base, "dist");
    await mkdir(path.join(root, "quickstart"), { recursive: true });
    await mkdir(path.join(root, "_astro"), { recursive: true });
    await mkdir(path.join(base, "dist-evil"), { recursive: true });
    await writeFile(path.join(root, "index.html"), "<h1>HOME</h1>");
    await writeFile(path.join(root, "404.html"), "<h1>NOT FOUND PAGE</h1>");
    await writeFile(path.join(root, "quickstart", "index.html"), "<h1>QUICKSTART</h1>");
    await writeFile(path.join(root, "about.html"), "<h1>ABOUT</h1>");
    await writeFile(path.join(root, "_astro", "app.js"), "export {};");
    await writeFile(path.join(root, "_astro", "font.woff2"), "woff2");
    await writeFile(path.join(root, "site.webmanifest"), "{}");
    await writeFile(path.join(base, "secret.txt"), "TOP SECRET");
    await writeFile(path.join(base, "dist-evil", "index.html"), "TOP SECRET EVIL");
    await symlink(path.join(base, "secret.txt"), path.join(root, "leak.txt"));
    await symlink(path.join(root, "about.html"), path.join(root, "alias.html"));

    server = createStaticPreviewServer(root);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
    const address = server.address();
    assert.ok(address && typeof address === "object");
    port = address.port;
  });

  after(async () => {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await rm(base, { force: true, recursive: true });
  });

  it("serves index, trailing-slash, extension-free, and explicit index.html routes", async () => {
    const cases: [string, number, string][] = [
      ["/", 200, "HOME"],
      ["/index.html", 200, "HOME"],
      ["/quickstart/", 200, "QUICKSTART"],
      ["/quickstart/index.html", 200, "QUICKSTART"],
      ["/about", 200, "ABOUT"],
      ["/about.html", 200, "ABOUT"],
      ["/alias.html", 200, "ABOUT"],
      ["/about/", 404, "NOT FOUND PAGE"],
      ["/nope", 404, "NOT FOUND PAGE"],
      ["/quickstart/?utm=1#x", 200, "QUICKSTART"],
    ];
    for (const [target, status, body] of cases) {
      const response = await rawGet(port, target);
      assert.equal(response.status, status, target);
      assert.ok(response.body.includes(body), `${target} -> ${response.body}`);
    }
  });

  it("redirects directory routes without a trailing slash like Cloudflare auto-trailing-slash", async () => {
    const cases: [string, string][] = [
      ["/quickstart", "/quickstart/"],
      ["/quickstart?utm=1", "/quickstart/?utm=1"],
      ["//quickstart", "/quickstart/"],
      ["/\\quickstart", "/quickstart/"],
    ];
    for (const [target, location] of cases) {
      const response = await rawGet(port, target);
      assert.equal(response.status, 307, target);
      assert.equal(response.headers.location, location, target);
      assert.equal(response.body, "", target);
    }
    // Files and `.html` siblings win over a directory redirect; missing directories still 404.
    assert.equal((await rawGet(port, "/about")).status, 200);
    assert.equal((await rawGet(port, "/_astro")).status, 404);
  });

  it("sets content types and nosniff, supports HEAD, and rejects other methods", async () => {
    const types: [string, string][] = [
      ["/", "text/html; charset=utf-8"],
      ["/_astro/app.js", "text/javascript; charset=utf-8"],
      ["/_astro/font.woff2", "font/woff2"],
      ["/site.webmanifest", "application/manifest+json; charset=utf-8"],
      ["/nope.js", "text/html; charset=utf-8"],
    ];
    for (const [target, type] of types) {
      const response = await rawGet(port, target);
      assert.equal(response.headers["content-type"], type, target);
      assert.equal(response.headers["x-content-type-options"], "nosniff");
    }
    const head = await rawGet(port, "/", "HEAD");
    assert.equal(head.status, 200);
    assert.equal(head.body, "");
    const post = await rawGet(port, "/", "POST");
    assert.equal(post.status, 405);
    assert.equal(post.headers.allow, "GET, HEAD");
  });

  it("never serves files outside the root", async () => {
    const attacks = [
      "/../secret.txt",
      "/..%2fsecret.txt",
      "/..%2Fsecret.txt",
      "/%2e%2e/secret.txt",
      "/%2e%2e%2fsecret.txt",
      "/quickstart/..%2f..%2fsecret.txt",
      "/..%5csecret.txt",
      "/%2E%2E%5C%2E%2E%5Csecret.txt",
      "/..%252fsecret.txt",
      "//../secret.txt",
      `/${encodeURIComponent(path.join(base, "secret.txt"))}`,
      `//${path.join(base, "secret.txt")}`,
      "/../dist-evil/index.html",
      "/..%2fdist-evil%2findex.html",
      "/..%2fdist-evil/",
      "/leak.txt",
      "/secret.txt%00.html",
    ];
    for (const target of attacks) {
      const response = await rawGet(port, target);
      assert.ok(!response.body.includes("TOP SECRET"), `${target} leaked a file outside the root`);
      assert.ok([400, 404].includes(response.status), `${target} -> ${response.status}`);
    }
    const malformed = await rawGet(port, "/%E0%A4%A");
    assert.equal(malformed.status, 400);
  });

  it("falls back to a plain 404 when the root has no 404.html", async () => {
    const empty = await mkdtemp(path.join(os.tmpdir(), "site-preview-empty-"));
    const bare = createStaticPreviewServer(empty);
    await new Promise<void>((resolve) => bare.listen(0, "127.0.0.1", () => resolve()));
    const address = bare.address();
    assert.ok(address && typeof address === "object");
    try {
      const response = await rawGet(address.port, "/");
      assert.equal(response.status, 404);
      assert.equal(response.body, "Not found");
    } finally {
      bare.closeAllConnections();
      await new Promise<void>((resolve) => bare.close(() => resolve()));
      await rm(empty, { force: true, recursive: true });
    }
  });
});
