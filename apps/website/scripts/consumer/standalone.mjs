import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { deriveIconAssets } from "@santi020k/site/brand";
import { createObservatoryFeedbackClient } from "@santi020k/site/feedback";
import { parseHeadersFile } from "@santi020k/site/verify";

const { packageVersion } = JSON.parse(readFileSync("packages.json", "utf8"));
const manifest = JSON.parse(readFileSync("node_modules/@santi020k/site/package.json", "utf8"));
assert.equal(manifest.name, "@santi020k/site");
assert.equal(manifest.version, packageVersion);
assert.equal(typeof createObservatoryFeedbackClient, "function");
assert.equal(typeof deriveIconAssets, "function");
assert.equal(typeof parseHeadersFile, "function");
const require = createRequire(import.meta.url);
for (const name of ["astro", "sharp", "@santi020k/lumen-astro", "@santi020k/og", "@santi020k/site-feedback"]) {
  assert.throws(() => require.resolve(name), { code: "MODULE_NOT_FOUND" });
}
