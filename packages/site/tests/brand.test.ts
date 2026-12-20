import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import sharp from "sharp";
import { deriveIconAssets, renderReadmeHeroSvg, writeIconSet } from "../src/brand/index.js";

const SAMPLE_FAVICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 56 56">
  <rect id="tile" width="56" height="56" rx="14" fill="#1b1a4b"/>
  <path fill="#f5f5fa" d="M10 14H46V19H10Z"/>
  <path fill="#f5bc4a" d="M26 39H46V45H26Z"/>
</svg>`;

/** The transform from auth/apps/website/scripts/generate-icons.mjs that deriveIconAssets replaces. */
function referenceDerive(source: string): { mask: string; maskable: string } {
  const tile = /\s*<rect id="tile"[^>]*fill="(#[\da-f]{6})"[^>]*\/>/iu;
  const geometry = source.replace(tile, "");
  return {
    mask: geometry.replace(/fill="#[\da-f]{6}"/giu, 'fill="#000000"'),
    maskable: source
      .replace('viewBox="0 0 56 56"', 'viewBox="-4 -4 64 64"')
      .replace(tile, '\n  <rect x="-4" y="-4" width="64" height="64" fill="$1"/>'),
  };
}

describe("deriveIconAssets", () => {
  it("matches the original generate-icons output for the 56-unit favicon contract", () => {
    const derived = deriveIconAssets(SAMPLE_FAVICON);
    const reference = referenceDerive(SAMPLE_FAVICON);
    assert.equal(derived.tileColor, "#1b1a4b");
    assert.equal(derived.maskIconSvg, reference.mask);
    assert.equal(derived.maskableIconSvg, reference.maskable);
    assert.doesNotMatch(derived.maskIconSvg, /id="tile"|#f5f5fa|#f5bc4a/u);
  });

  it("pads other viewBox sizes proportionally instead of silently skipping them", () => {
    const derived = deriveIconAssets(
      '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 28 28"><rect id="tile" width="28" height="28" fill="#0F766E"/><path fill="#ffffff" d="M4 4H24V24H4Z"/></svg>',
    );
    assert.equal(derived.tileColor, "#0F766E");
    assert.match(derived.maskableIconSvg, /viewBox="-2 -2 32 32"/u);
    assert.match(derived.maskableIconSvg, /<rect x="-2" y="-2" width="32" height="32" fill="#0F766E"\/>/u);
  });

  it("rejects favicons without the named tile or a numeric viewBox", () => {
    assert.throws(
      () => deriveIconAssets('<svg viewBox="0 0 56 56"><rect width="56" height="56" fill="#1b1a4b"/></svg>'),
      /named background tile/u,
    );
    assert.throws(
      () => deriveIconAssets('<svg><rect id="tile" width="56" height="56" fill="#1b1a4b"/></svg>'),
      /numeric viewBox/u,
    );
  });
});

describe("writeIconSet", () => {
  it("writes mask/maskable SVGs and an opaque apple-touch-icon.png into a new directory", async () => {
    const tmp = await mkdtemp(path.join(os.tmpdir(), "site-brand-"));
    try {
      const faviconPath = path.join(tmp, "favicon.svg");
      await writeFile(faviconPath, SAMPLE_FAVICON);
      const outputDir = path.join(tmp, "public", "icons");
      const written = await writeIconSet({ faviconPath, outputDir });

      assert.equal(written.appleTouchIconPath, path.join(outputDir, "apple-touch-icon.png"));
      assert.equal(await readFile(written.maskIconPath, "utf8"), deriveIconAssets(SAMPLE_FAVICON).maskIconSvg);
      assert.equal(await readFile(written.maskableIconPath, "utf8"), deriveIconAssets(SAMPLE_FAVICON).maskableIconSvg);

      const png = sharp(written.appleTouchIconPath);
      const metadata = await png.metadata();
      assert.equal(metadata.format, "png");
      assert.equal(metadata.width, 180);
      assert.equal(metadata.height, 180);

      const { data, info } = await png.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      const pixel = (x: number, y: number) =>
        Array.from(data.subarray((y * info.width + x) * 4, (y * info.width + x) * 4 + 4));
      // Corners are the full-bleed tile color (#1b1a4b) with no transparency.
      assert.deepEqual(pixel(0, 0), [0x1b, 0x1a, 0x4b, 255]);
      assert.deepEqual(pixel(179, 179), [0x1b, 0x1a, 0x4b, 255]);
      for (let index = 3; index < data.length; index += 4) {
        assert.equal(data[index], 255, "apple-touch-icon.png must be fully opaque");
      }
      // Geometry lands where the padded viewBox puts it: the bar spans y=14-19 units -> 50.6-64.7px.
      const inside = pixel(90, 57);
      const outside = pixel(90, 67);
      assert.deepEqual(inside.slice(0, 3), [0xf5, 0xf5, 0xfa]);
      assert.deepEqual(outside.slice(0, 3), [0x1b, 0x1a, 0x4b]);
    } finally {
      await rm(tmp, { force: true, recursive: true });
    }
  });

  it("honours appleTouchSize and validates it", async () => {
    const tmp = await mkdtemp(path.join(os.tmpdir(), "site-brand-size-"));
    try {
      const faviconPath = path.join(tmp, "favicon.svg");
      await writeFile(faviconPath, SAMPLE_FAVICON);
      const written = await writeIconSet({ appleTouchSize: 192, faviconPath, outputDir: tmp });
      const metadata = await sharp(written.appleTouchIconPath).metadata();
      assert.equal(metadata.width, 192);
      await assert.rejects(writeIconSet({ appleTouchSize: 0, faviconPath, outputDir: tmp }), RangeError);
      await assert.rejects(writeIconSet({ appleTouchSize: 180.5, faviconPath, outputDir: tmp }), RangeError);
    } finally {
      await rm(tmp, { force: true, recursive: true });
    }
  });
});

describe("renderReadmeHeroSvg", () => {
  it("renders XML-escaped README hero SVGs, including attribute values", async () => {
    const svg = renderReadmeHeroSvg({
      accentHex: "#b86c08",
      brandHex: "#363396",
      eyebrow: "ASTRO & LUMEN",
      headlineLine1: "One Astro shell.",
      headlineLine2: "Every <product> site.",
      inkHex: '#161533" onload="alert(1)',
      markAccentPath: "M26 39H46V45H26Z",
      markPrimaryPath: "M10 11H46V19H10Z",
      mode: "light",
      name: "Site",
      repoPath: "santi020k / site",
      surfaceHex: "#f5f5fa",
    });
    assert.match(svg, /ASTRO &amp; LUMEN/u);
    assert.match(svg, /Every &lt;product&gt; site\./u);
    assert.match(svg, /width="1200" height="360"/u);
    assert.doesNotMatch(svg, /onload="/u);
    const metadata = await sharp(Buffer.from(svg)).metadata();
    assert.equal(metadata.width, 1200);
    assert.equal(metadata.height, 360);
  });
});
