import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { auditBuiltSite, createStaticPreviewServer } from "../src/index.js";

describe("@santi020k/site-verify", () => {
  it("audits built HTML artifacts and catches missing metadata or unsafe blank links", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "site-verify-"));
    try {
      await writeFile(path.join(dir, "robots.txt"), "User-agent: *\nAllow: /\n");
      await writeFile(path.join(dir, "sitemap-index.xml"), "<sitemapindex />");
      await writeFile(path.join(dir, "llms.txt"), "# Demo\n");
      await writeFile(
        path.join(dir, "index.html"),
        `<!doctype html><html><head>
          <title>Home</title>
          <meta name="description" content="Demo site" />
          <link rel="canonical" href="https://demo.santi020k.com/" />
          <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
          <meta property="og:image" content="https://demo.santi020k.com/og/home.webp" />
        </head><body><h1>Demo</h1><a href="https://example.com" target="_blank" rel="noopener noreferrer">Ext</a></body></html>`,
      );
      await writeFile(
        path.join(dir, "404.html"),
        `<!doctype html><html><head><title>404</title><meta name="description" content="Missing" /><meta name="robots" content="noindex, nofollow" /></head><body><h1>Not found</h1></body></html>`,
      );

      const passing = await auditBuiltSite({
        distDir: dir,
        requireLlmsTxt: true,
        requiredRoutes: ["/", "/404.html"],
        siteUrl: "https://demo.santi020k.com",
      });
      assert.equal(passing.ok, true);
      assert.deepEqual(passing.findings, []);

      await mkdir(path.join(dir, "bad"), { recursive: true });
      await writeFile(
        path.join(dir, "bad", "index.html"),
        `<html><head><title>Bad</title></head><body><a href="https://example.com" target="_blank">Unsafe</a></body></html>`,
      );
      const failing = await auditBuiltSite({
        distDir: dir,
        requiredRoutes: ["/bad/"],
        siteUrl: "https://demo.santi020k.com",
      });
      assert.equal(failing.ok, false);
      assert.ok(failing.findings.some((finding) => finding.code === "unsafe-blank-link"));
      assert.ok(failing.findings.some((finding) => finding.code === "missing-canonical"));
    } finally {
      await rm(dir, { force: true, recursive: true });
    }
  });

  it("serves built files and prevents path traversal", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "site-preview-"));
    await writeFile(path.join(dir, "index.html"), "<h1>OK</h1>");
    await writeFile(path.join(dir, "404.html"), "<h1>404</h1>");
    const server = createStaticPreviewServer(dir);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
    const address = server.address();
    const port = typeof address === "object" && address ? address.port : 0;

    try {
      const ok = await fetch(`http://127.0.0.1:${port}/`);
      assert.equal(ok.status, 200);
      const missing = await fetch(`http://127.0.0.1:${port}/nope`);
      assert.equal(missing.status, 404);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      await rm(dir, { force: true, recursive: true });
    }
  });
});
