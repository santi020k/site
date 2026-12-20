import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { packageVersion, sitePackages } from "../apps/website/src/lib/packages.ts";

// Resolve the website's exact dependencies without installing workspace links into the consumer.
const website = "apps/website";
const dependencies = [
  "astro",
  "@astrojs/markdown-satteri",
  "@astrojs/sitemap",
  "@santi020k/lumen-astro",
  "@santi020k/og",
];
const external = dependencies.map((name) => {
  const manifest = readFileSync(join(website, "node_modules", name, "package.json"), "utf8");
  return `${name}@${JSON.parse(manifest).version}`;
});

const cwd = mkdtempSync(join(tmpdir(), "site-consumer-"));
try {
  execFileSync("pnpm", ["--filter", "./packages/*", "pack", "--pack-destination", cwd], { stdio: "inherit" });
  const tarballs = readdirSync(cwd).filter((name) => name.endsWith(".tgz"));
  assert.equal(tarballs.length, sitePackages.length, "Expected one tarball per documented Site package");

  cpSync(join(website, "scripts/consumer"), cwd, { recursive: true });
  for (const file of [
    "astro.config.mjs",
    "public/_headers",
    "public/favicon.svg",
    "public/site.webmanifest",
    "scripts/generate-icons.mjs",
    "src/pages/robots.txt.ts",
  ]) {
    cpSync(join(website, file), join(cwd, file));
  }
  writeFileSync(join(cwd, "package.json"), JSON.stringify({ private: true, type: "module" }));
  writeFileSync(join(cwd, "packages.json"), JSON.stringify({ packageVersion, sitePackages }));

  const options = { cwd, stdio: "inherit", env: { ...process.env, ASTRO_TELEMETRY_DISABLED: "1" } };
  execFileSync(
    "npm",
    ["install", "--ignore-scripts", "--prefer-offline", "--no-audit", "--no-fund", ...external, ...tarballs],
    options,
  );
  execFileSync(process.execPath, ["scripts/generate-icons.mjs"], options);
  execFileSync(join(cwd, "node_modules/.bin/astro"), ["build"], options);
  execFileSync(process.execPath, ["verify.mjs"], options);
} finally {
  rmSync(cwd, { force: true, recursive: true });
}
