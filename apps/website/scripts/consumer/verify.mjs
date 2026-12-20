import assert from "node:assert/strict";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { auditBuiltSite, createStaticPreviewServer } from "@santi020k/site-verify";

const { packageVersion, sitePackages } = JSON.parse(readFileSync("packages.json", "utf8"));

await Promise.all(
  sitePackages.map(async ({ name, exports }) => {
    const manifest = JSON.parse(readFileSync(`node_modules/${name}/package.json`, "utf8"));
    assert.equal(manifest.version, packageVersion, name);
    if (name === "@santi020k/site-astro") {
      assert.equal(manifest.dependencies["@santi020k/site-feedback"], packageVersion);
    }
    const api = await import(name);
    for (const key of exports) {
      // Both Astro components are imported and rendered by the sample page.
      if (!key.endsWith(".astro")) assert.ok(Object.hasOwn(api, key), `${name} does not export ${key}`);
    }
  }),
);

const report = await auditBuiltSite({
  distDir: "dist",
  requiredRoutes: ["/"],
  siteUrl: "https://site.santi020k.com",
});
assert.deepEqual(report.findings, []);

const preview = createStaticPreviewServer("dist");
try {
  preview.listen(0, "127.0.0.1");
  await once(preview, "listening");
  const origin = `http://127.0.0.1:${preview.address().port}`;
  const response = await fetch(origin);
  assert.equal(response.status, 200);
  assert.ok(response.headers.has("Content-Security-Policy"));
  const html = await response.text();
  assert.match(html, /id="main-content"/u);
  assert.match(html, /<h1>Privacy<\/h1>/u);
  assert.equal((await fetch(`${origin}/_headers`)).status, 404);
  assert.equal((await fetch(`${origin}/api/feedback/projects/site/config`)).status, 404);
} finally {
  preview.close();
}
console.log(`Verified ${sitePackages.length} installed Site packages at ${packageVersion}`);
