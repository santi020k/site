import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, utimes, writeFile } from "node:fs/promises";
import type { Server } from "node:http";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import {
  type ConsoleMessageLike,
  createStaticPreviewServer,
  type PlaywrightPageLike,
  parseHeadersFile,
  resolveHeaders,
  runRouteContract,
} from "../src/verify/index.js";

const HEADERS_FILE = `# Security headers for every response.
/*
  Content-Security-Policy: default-src 'self'
  X-Frame-Options: DENY
  X-Robots-Tag: noarchive

/_astro/*
  Cache-Control: public, max-age=31536000, immutable

/docs/*
  X-Robots-Tag: noindex

/files/:name.pdf
  Content-Disposition: attachment; filename=":name.pdf"
  Link: </docs/:splat>; rel="canonical"

/embed/*
  ! X-Frame-Options
  ! Content-Security-Policy
  Content-Security-Policy: frame-ancestors https://partner.example
  X-Source: :splat

https://:version.demo.workers.dev/*
  X-Robots-Tag: noindex
`;

describe("parseHeadersFile", () => {
  it("parses blocks, sorts rules the way Cloudflare evaluates them, and keeps host rules", () => {
    const { problems, rules } = parseHeadersFile(HEADERS_FILE);
    assert.deepEqual(problems, []);
    assert.deepEqual(
      rules.map(({ pattern }) => pattern),
      ["/*", "/_astro/*", "/docs/*", "/embed/*", "/files/:name.pdf", "https://:version.demo.workers.dev/*"],
    );
    const embed = rules.find(({ pattern }) => pattern === "/embed/*");
    assert.deepEqual(embed?.detach, ["x-frame-options", "content-security-policy"]);
    assert.equal(embed?.line, 17);
  });

  it("merges blocks with the same pattern and joins repeated names in a rule", () => {
    const { rules } = parseHeadersFile("/a\n  X-Tag: one\n  x-tag: two\n\n/a\n  ! Server\n  X-Other: three\n");
    assert.equal(rules.length, 1);
    assert.deepEqual(
      [...(rules[0]?.set ?? [])],
      [
        ["x-tag", "one, two"],
        ["x-other", "three"],
      ],
    );
    assert.deepEqual(rules[0]?.detach, ["server"]);
  });

  it("reports the lines Cloudflare rejects", () => {
    const source = [
      "X-Early: header before any pattern",
      "/no-headers",
      "/broken",
      "  Missing separator",
      "  : no name",
      "  Bad Name: value",
      "  X-Empty:",
      "  !NoSpace",
      "/two/*/splats/*",
      "  X-A: b",
      "/:id/:id",
      "  X-A: b",
      `/long\n  X-Long: ${"a".repeat(2000)}`,
    ].join("\n");
    const { problems, rules } = parseHeadersFile(source);
    assert.deepEqual(
      problems.map(({ line, message }) => `${line} ${message}`),
      [
        "1 Expected a URL pattern starting with / before any header",
        "2 No headers specified for /no-headers",
        "3 No headers specified for /broken",
        "4 Expected `Name: value` or `! Name`",
        "5 Header name is empty or contains spaces",
        "6 Header name is empty or contains spaces",
        "7 No value for header x-empty",
        "8 Expected `Name: value` or `! Name`",
        "9 A pattern may contain only one splat (*)",
        "11 Placeholder :id is used twice",
        "14 Line is longer than 2000 characters",
        "13 No headers specified for /long",
      ].sort((left, right) => Number.parseInt(left, 10) - Number.parseInt(right, 10)),
    );
    assert.deepEqual(rules, []);
  });

  it("stops at Cloudflare's 100-rule limit", () => {
    const source = Array.from({ length: 101 }, (_, index) => `/page-${index}\n  X-Index: ${index}`).join("\n");
    const { problems, rules } = parseHeadersFile(source);
    assert.equal(rules.length, 100);
    assert.deepEqual(problems, [{ line: 201, message: "More than 100 rules; Cloudflare ignores the rest" }]);
  });
});

describe("resolveHeaders", () => {
  const file = parseHeadersFile(HEADERS_FILE);
  const defaults = { "Cache-Control": "public, max-age=0, must-revalidate", "Content-Type": "text/html" };

  it("applies every matching rule over the defaults", () => {
    const home = resolveHeaders(file, "/", defaults);
    assert.equal(home.get("content-security-policy"), "default-src 'self'");
    assert.equal(home.get("x-frame-options"), "DENY");
    assert.equal(home.get("cache-control"), "public, max-age=0, must-revalidate");

    const asset = resolveHeaders(file, "/_astro/app.CAzF.js", defaults);
    assert.equal(asset.get("cache-control"), "public, max-age=31536000, immutable");
    assert.equal(asset.get("content-type"), "text/html");
  });

  it("joins a header set by several rules and detaches before setting", () => {
    assert.equal(resolveHeaders(file, "/docs/intro/").get("x-robots-tag"), "noarchive, noindex");

    const embed = resolveHeaders(file, "/embed/widget/");
    assert.equal(embed.get("x-frame-options"), null);
    assert.equal(embed.get("content-security-policy"), "frame-ancestors https://partner.example");
    assert.equal(embed.get("x-source"), "widget/");
  });

  it("fills placeholders, leaves unknown ones, and never matches host rules or partial paths", () => {
    const pdf = resolveHeaders(file, "/files/report.pdf");
    assert.equal(pdf.get("content-disposition"), 'attachment; filename="report.pdf"');
    assert.equal(pdf.get("link"), '</docs/:splat>; rel="canonical"');
    assert.equal(resolveHeaders(file, "/files/a/b.pdf").get("content-disposition"), null);
    assert.equal(resolveHeaders(file, "/_astro").get("cache-control"), null);
    assert.equal(resolveHeaders(file.rules, "/x").get("x-robots-tag"), "noarchive");
  });
});

describe("createStaticPreviewServer with _headers", () => {
  let root: string;
  let server: Server;
  let base: string;

  before(async () => {
    root = await mkdtemp(path.join(os.tmpdir(), "site-headers-"));
    await mkdir(path.join(root, "_astro"), { recursive: true });
    await writeFile(path.join(root, "index.html"), "<h1>HOME</h1>");
    await writeFile(path.join(root, "404.html"), "<h1>NOT FOUND PAGE</h1>");
    await writeFile(path.join(root, "_astro", "app.js"), "export {};");
    await writeFile(path.join(root, "_headers"), HEADERS_FILE);
    await writeFile(path.join(root, "_redirects"), "/old / 301");
    server = createStaticPreviewServer(root);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
    const address = server.address();
    assert.ok(address && typeof address === "object");
    base = `http://127.0.0.1:${address.port}`;
  });

  after(async () => {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await rm(root, { force: true, recursive: true });
  });

  it("sends production headers on pages, assets, and the 404 page", async () => {
    const home = await fetch(`${base}/`);
    assert.equal(home.headers.get("content-security-policy"), "default-src 'self'");
    assert.equal(home.headers.get("cache-control"), "no-store");
    assert.equal(home.headers.get("content-type"), "text/html; charset=utf-8");

    const asset = await fetch(`${base}/_astro/app.js`);
    assert.equal(asset.headers.get("cache-control"), "public, max-age=31536000, immutable");

    const missing = await fetch(`${base}/missing/`);
    assert.equal(missing.status, 404);
    assert.equal(missing.headers.get("x-frame-options"), "DENY");
  });

  it("never serves host configuration files", async () => {
    for (const target of ["/_headers", "/_redirects", "/_headers/", "/_HEADERS", "/%5Fheaders", "//_headers"]) {
      const response = await fetch(`${base}${target}`);
      assert.equal(response.status, 404, target);
      assert.ok((await response.text()).includes("NOT FOUND PAGE"), target);
    }
  });

  it("picks up a rebuilt _headers file without a restart", async () => {
    const headersPath = path.join(root, "_headers");
    try {
      await writeFile(headersPath, "/*\n  X-Frame-Options: SAMEORIGIN\n");
      // Some file systems keep whole-second modification times; make the change visible to stat.
      await utimes(headersPath, new Date(), new Date(Date.now() + 5000));
      assert.equal((await fetch(`${base}/`)).headers.get("x-frame-options"), "SAMEORIGIN");
    } finally {
      await writeFile(headersPath, HEADERS_FILE);
      await utimes(headersPath, new Date(), new Date(Date.now() + 10_000));
    }
    assert.equal((await fetch(`${base}/`)).headers.get("x-frame-options"), "DENY");
  });

  it("can ignore _headers", async () => {
    const plain = createStaticPreviewServer(root, { headersFile: false });
    await new Promise<void>((resolve) => plain.listen(0, "127.0.0.1", () => resolve()));
    try {
      const address = plain.address();
      assert.ok(address && typeof address === "object");
      const response = await fetch(`http://127.0.0.1:${address.port}/`);
      assert.equal(response.headers.get("content-security-policy"), null);
    } finally {
      plain.closeAllConnections();
      await new Promise<void>((resolve) => plain.close(() => resolve()));
    }
  });
});

describe("runRouteContract", () => {
  function fakePage(events: { console?: ConsoleMessageLike[]; pageErrors?: Error[] }) {
    const listeners = new Map<string, Set<(payload: never) => void>>();
    const calls: string[] = [];
    const page: PlaywrightPageLike = {
      emulateMedia: (options) => {
        calls.push(`media ${options.colorScheme} ${options.reducedMotion}`);
        return Promise.resolve();
      },
      evaluate: async <T>() => false as T,
      goto: (url) => {
        calls.push(`goto ${url}`);
        for (const message of events.console ?? []) {
          for (const listener of listeners.get("console") ?? []) listener(message as never);
        }
        for (const error of events.pageErrors ?? []) {
          for (const listener of listeners.get("pageerror") ?? []) listener(error as never);
        }
        return Promise.resolve();
      },
      locator: () => ({ count: async () => 1, getAttribute: async () => null }),
      off: (event: string, listener: (payload: never) => void) => listeners.get(event)?.delete(listener),
      on: (event: string, listener: (payload: never) => void) => {
        const set = listeners.get(event) ?? new Set();
        set.add(listener);
        listeners.set(event, set);
      },
    };
    return { calls, listeners, page };
  }

  const message = (type: string, text: string): ConsoleMessageLike => ({ text: () => text, type: () => type });

  it("reports layout, accessibility, console errors, and uncaught exceptions, then stops listening", async () => {
    const { calls, listeners, page } = fakePage({
      console: [
        message("log", "hello"),
        message("error", "Refused to execute inline script because it violates the Content Security Policy"),
      ],
      pageErrors: [new TypeError("x is undefined")],
    });
    const report = await runRouteContract({
      analyzeAccessibility: async () => [{ id: "color-contrast", impact: "serious" }],
      colorScheme: "dark",
      page,
      route: "/quickstart/",
    });
    assert.deepEqual(report, {
      colorScheme: "dark",
      consoleErrors: [
        "Refused to execute inline script because it violates the Content Security Policy",
        "Uncaught TypeError: x is undefined",
      ],
      h1Count: 1,
      hasHorizontalOverflow: false,
      route: "/quickstart/",
      violations: [{ id: "color-contrast", impact: "serious" }],
    });
    assert.deepEqual(calls, ["media dark reduce", "goto /quickstart/"]);
    assert.equal(
      [...listeners.values()].reduce((total, set) => total + set.size, 0),
      0,
    );
  });

  it("works with page objects that cannot listen for events", async () => {
    const { page } = fakePage({});
    const { off: _off, on: _on, ...minimal } = page;
    const report = await runRouteContract({
      analyzeAccessibility: async () => [],
      colorScheme: "light",
      page: minimal,
      route: "/",
    });
    assert.deepEqual(report.consoleErrors, []);
  });
});
