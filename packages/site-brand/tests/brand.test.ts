import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { deriveIconAssets, renderReadmeHeroSvg, writeIconSet } from "../src/index.js";

const SAMPLE_FAVICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 56 56">
  <rect id="tile" width="56" height="56" rx="14" fill="#1b1a4b"/>
  <path fill="#f5f5fa" d="M10 14H46V19H10Z"/>
</svg>`;

describe("@santi020k/site-brand", () => {
  it("derives mask-icon, maskable-icon, and apple-touch-icon.png", async () => {
    const derived = deriveIconAssets(SAMPLE_FAVICON);
    assert.equal(derived.tileColor, "#1b1a4b");
    assert.match(derived.maskIconSvg, /fill="#000000"/u);
    assert.match(derived.maskableIconSvg, /viewBox="-4 -4 64 64"/u);

    const tmp = await mkdtemp(path.join(os.tmpdir(), "site-brand-"));
    try {
      const faviconPath = path.join(tmp, "favicon.svg");
      await writeFile(faviconPath, SAMPLE_FAVICON);
      const written = await writeIconSet({ faviconPath, outputDir: tmp });
      const pngStat = await stat(written.appleTouchIconPath);
      assert.ok(pngStat.size > 100);
      assert.match(await readFile(written.maskIconPath, "utf8"), /#000000/u);
    } finally {
      await rm(tmp, { force: true, recursive: true });
    }
  });

  it("renders XML-escaped README hero SVGs", () => {
    const svg = renderReadmeHeroSvg({
      accentHex: "#b86c08",
      brandHex: "#363396",
      eyebrow: "ASTRO & LUMEN",
      headlineLine1: "One Astro shell.",
      headlineLine2: "Every product site.",
      inkHex: "#161533",
      markAccentPath: "M26 39H46V45H26Z",
      markPrimaryPath: "M10 11H46V19H10Z",
      mode: "light",
      name: "Site",
      repoPath: "santi020k / site",
      surfaceHex: "#f5f5fa",
    });
    assert.match(svg, /ASTRO &amp; LUMEN/u);
    assert.match(svg, /width="1200" height="360"/u);
  });
});
