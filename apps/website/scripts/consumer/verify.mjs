import assert from "node:assert/strict";
import { once } from "node:events";
import { readdirSync, readFileSync } from "node:fs";
import { auditBuiltSite, createStaticPreviewServer } from "@santi020k/site/verify";

const { packageVersion, sitePackages } = JSON.parse(readFileSync("packages.json", "utf8"));

await Promise.all(
  sitePackages.map(async ({ name, exports }) => {
    const api = await import(name);
    for (const key of exports) {
      // Both Astro components are imported and rendered by the sample page.
      if (!key.endsWith(".astro")) assert.ok(Object.hasOwn(api, key), `${name} does not export ${key}`);
    }
  }),
);

// Lumen's phone data must stay out of the scripts that every page loads.
const lumenMajor = Number(process.argv[2]?.split(".")[0]);
const scripts = readdirSync("dist/_astro").filter((name) => name.endsWith(".js"));
const named = (pattern) => scripts.filter((name) => pattern.test(name));
const phoneChunks = named(/^(?:lumen-phone-|[a-z]{2}\.generated\.)/u);
assert.equal(named(/^lumen-phone-metadata\./u).length, 1);
// Lumen 6 ships one flag catalog. Lumen 7 loads each flag from its own file.
assert.equal(named(/^lumen-phone-flags\./u).length, lumenMajor === 6 ? 1 : 0);
assert.equal(named(/^[a-z]{2}\.generated\./u).length > 200, lumenMajor === 7);
const page = readFileSync("dist/index.html", "utf8");
for (const name of phoneChunks) assert.ok(!page.includes(name), `The page loads ${name} at startup`);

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
  for (const expected of [
    "Fixture navigation",
    "Fixture credits",
    'name="fixture"',
    "Feedback stays on this device.",
    "santi-site-shell",
    "santi-site-main",
    "santi-legal-shell",
    "santi-legal-body",
  ]) {
    assert.ok(html.includes(expected), expected);
  }
  const icons = ["favicon.svg", "mask-icon.svg", "apple-touch-icon.png", "site.webmanifest"];
  await Promise.all(
    [...icons, "maskable-icon.svg"].map(async (name) => {
      if (icons.includes(name)) assert.ok(html.includes(`href="/${name}"`), name);
      const asset = await fetch(new URL(name, origin));
      assert.equal(asset.status, 200, name);
      assert.ok((await asset.arrayBuffer()).byteLength > 0);
    }),
  );
  const css = readFileSync("node_modules/@santi020k/site/styles/shell.css", "utf8");
  for (const hook of ["--site-width", "--site-gutter", ".santi-site-main", ".table-scroll"]) {
    assert.ok(css.includes(hook), hook);
  }
  assert.equal((await fetch(`${origin}/_headers`)).status, 404);
  assert.equal((await fetch(`${origin}/api/feedback/projects/site/config`)).status, 404);
} finally {
  preview.close();
}
console.log(
  `Verified ${sitePackages.length} installed Site modules at ${packageVersion} with Lumen ${process.argv[2]}`,
);
