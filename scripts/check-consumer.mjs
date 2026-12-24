import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { packageVersion, sitePackages } from "../apps/website/src/lib/packages.ts";
import { checkContract } from "./check-contract.mjs";

// Resolve the website's exact dependencies without installing workspace links into the consumer.
const website = "apps/website";
const dependencies = [
  "astro",
  "sharp",
  "@astrojs/markdown-satteri",
  "@types/node",
  "@astrojs/sitemap",
  "@santi020k/og",
];
const installed = (name) =>
  JSON.parse(readFileSync(join(website, "node_modules", name, "package.json"), "utf8")).version;
const external = dependencies.map((name) => `${name}@${installed(name)}`);
// Build with the website's Lumen version and the last release of the other major in the peer range.
// Lumen 6 goes last because the baseline release below does not accept Lumen 7.
const lumen = "@santi020k/lumen-astro";
const lumenVersions = [installed(lumen), "6.1.0"];

// The release that every later 1.x version must stay compatible with.
const baseline = "1.0.0";

const cwd = mkdtempSync(join(tmpdir(), "site-consumer-"));
try {
  const tarball = "santi020k-site.tgz";
  const registry = process.argv.includes("--registry");
  if (!registry) cpSync(join("dist", packageVersion, tarball), join(cwd, tarball));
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
  // Use Astro's locked highlighter so a partially published Shiki release cannot break the fixture.
  const fromAstro = createRequire(realpathSync(join(website, "node_modules/astro/package.json")));
  const overrides = { shiki: fromAstro("shiki/package.json").version };
  writeFileSync(join(cwd, "package.json"), JSON.stringify({ private: true, type: "module", overrides }));
  writeFileSync(join(cwd, "packages.json"), JSON.stringify({ packageVersion, sitePackages }));

  const options = { cwd, stdio: "inherit", env: { ...process.env, ASTRO_TELEMETRY_DISABLED: "1" } };
  const flags = ["--ignore-scripts", "--no-audit", "--no-fund"];
  execFileSync(
    "npm",
    [
      "install",
      ...flags,
      registry ? "--prefer-online" : "--prefer-offline",
      registry ? `@santi020k/site@${packageVersion}` : `./${tarball}`,
    ],
    options,
  );
  execFileSync(process.execPath, ["standalone.mjs"], options);
  // Compile a browser-only client before Astro or any Node declarations are installed.
  // `typescript` is Microsoft's TypeScript 6 package, which names its compiler `tsc6`.
  const tsc = join(process.cwd(), "node_modules/typescript/bin/tsc6");
  execFileSync(
    process.execPath,
    [tsc, "--strict", "--noEmit", "--target", "ES2023", "--module", "NodeNext", "browser.ts"],
    options,
  );
  for (const version of lumenVersions) {
    // npm stops here when the peer range rejects this Lumen version.
    execFileSync("npm", ["install", ...flags, "--prefer-offline", ...external, `${lumen}@${version}`], options);
    execFileSync("npm", ["ci", ...flags, "--prefer-offline"], options);
    execFileSync(process.execPath, ["scripts/generate-icons.mjs"], options);
    rmSync(join(cwd, "dist"), { force: true, recursive: true });
    execFileSync(join(cwd, "node_modules/.bin/astro"), ["build"], options);
    execFileSync(process.execPath, ["verify.mjs", version], options);
  }

  // Compare every published module with the packed build. Copy declarations out of
  // node_modules so TypeScript cannot deduplicate two packages with the same version.
  execFileSync(
    "npm",
    ["install", ...flags, "--prefer-online", `previous-site@npm:@santi020k/site@${baseline}`],
    options,
  );
  cpSync(join(cwd, "node_modules/previous-site/dist"), join(cwd, "previous"), { recursive: true });
  await checkContract(cwd, "@santi020k/site", "previous-site", "previous");
  cpSync("scripts/upgrade.mjs", join(cwd, "upgrade.mjs"));
  execFileSync(process.execPath, ["upgrade.mjs"], options);
  const checks = ["astro", "feedback", "brand", "verify"].map(
    (name) =>
      `type ${name} = Compatible<typeof import("./previous/${name}/index.js"), typeof import("@santi020k/site/${name}")>;`,
  );
  writeFileSync(
    join(cwd, "compatibility.ts"),
    ["type Compatible<Old, Next extends Old> = Next;", ...checks].join("\n"),
  );
  execFileSync(
    process.execPath,
    // Match Astro's compiler settings for third-party declarations such as optional storage drivers.
    // TypeScript still checks every assignment in compatibility.ts and the bare browser test above.
    [
      tsc,
      "--strict",
      "--noEmit",
      "--target",
      "ES2023",
      "--module",
      "NodeNext",
      "--types",
      "node",
      "--skipLibCheck",
      "compatibility.ts",
    ],
    options,
  );
  console.log(`Checked packed Site exports against ${baseline}.`);
} finally {
  rmSync(cwd, { force: true, recursive: true });
}
