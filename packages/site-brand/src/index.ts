import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const TILE_PATTERN = /\s*<rect id="tile"[^>]*fill="(#[\da-f]{6})"[^>]*\/>/iu;

export interface DerivedIconAssets {
  maskIconSvg: string;
  maskableIconSvg: string;
  tileColor: string;
}

export function deriveIconAssets(faviconSvg: string): DerivedIconAssets {
  const match = TILE_PATTERN.exec(faviconSvg);
  const tileColor = match?.[1];
  if (!tileColor) {
    throw new Error('The favicon SVG is missing its named background tile (<rect id="tile" ... fill="#rrggbb"/>)');
  }
  const geometry = faviconSvg.replace(TILE_PATTERN, "");
  const maskIconSvg = geometry.replace(/fill="#[\da-f]{6}"/giu, 'fill="#000000"');
  const maskableIconSvg = faviconSvg
    .replace('viewBox="0 0 56 56"', 'viewBox="-4 -4 64 64"')
    .replace(TILE_PATTERN, '\n  <rect x="-4" y="-4" width="64" height="64" fill="$1"/>');
  return { maskIconSvg, maskableIconSvg, tileColor };
}

export interface WriteIconSetOptions {
  appleTouchSize?: number;
  faviconPath: string;
  outputDir: string;
}

export async function writeIconSet(options: WriteIconSetOptions): Promise<{
  appleTouchIconPath: string;
  maskIconPath: string;
  maskableIconPath: string;
}> {
  const source = await readFile(options.faviconPath, "utf8");
  const { maskIconSvg, maskableIconSvg } = deriveIconAssets(source);

  const maskIconPath = path.join(options.outputDir, "mask-icon.svg");
  const maskableIconPath = path.join(options.outputDir, "maskable-icon.svg");
  const appleTouchIconPath = path.join(options.outputDir, "apple-touch-icon.png");
  const size = options.appleTouchSize ?? 180;

  const pngBuffer = await sharp(Buffer.from(maskableIconSvg)).resize(size, size).png().toBuffer();

  await Promise.all([
    writeFile(maskIconPath, maskIconSvg, "utf8"),
    writeFile(maskableIconPath, maskableIconSvg, "utf8"),
    writeFile(appleTouchIconPath, pngBuffer),
  ]);

  return { appleTouchIconPath, maskIconPath, maskableIconPath };
}

export interface ReadmeHeroOptions {
  accentHex: string;
  brandHex: string;
  eyebrow: string;
  headlineLine1: string;
  headlineLine2: string;
  inkHex: string;
  markAccentPath: string;
  markPrimaryPath: string;
  mode: "dark" | "light";
  name: string;
  repoPath: string;
  surfaceHex: string;
}

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

export function renderReadmeHeroSvg(options: ReadmeHeroOptions): string {
  const title = `${options.name} by santi020k — ${options.headlineLine1} ${options.headlineLine2}`;
  const rings = [4.4, 5.0, 5.6, 6.2, 6.8, 7.4, 8.0, 8.6]
    .map((scale, index) => {
      const opacity = (0.95 - index * 0.115).toFixed(2);
      const strokeWidth = (1.5 / scale).toFixed(3);
      return `    <use xlink:href="#mark" transform="scale(${scale}) translate(-28 -28)" stroke-opacity="${opacity}" stroke-width="${strokeWidth}"/>`;
    })
    .join("\n");

  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1200" height="360" viewBox="0 0 1200 360" role="img" aria-labelledby="readme-title readme-description">
  <title id="readme-title">${escapeXml(title)}</title>
  <desc id="readme-description">${escapeXml(options.eyebrow)} (${options.mode} mode).</desc>
  <rect x="1" y="1" width="1198" height="358" rx="22" fill="${options.surfaceHex}" stroke="${options.brandHex}" stroke-opacity=".24"/>
  <path d="M778 25V335" stroke="${options.brandHex}" stroke-opacity=".16"/>
  <svg x="48" y="86" width="280" height="72" viewBox="0 0 140 36" aria-hidden="true">
    <g transform="translate(-4 -4.4) scale(.8)" fill="${options.inkHex}">
      <path id="mark" d="${options.markPrimaryPath}"/>
      <path fill="${options.accentHex}" d="${options.markAccentPath}"/>
    </g>
    <text x="46" y="28.5" font-family="-apple-system,BlinkMacSystemFont,Segoe UI,Arial,sans-serif" font-size="30" font-weight="800" letter-spacing="-0.8" fill="${options.inkHex}">${escapeXml(options.name)}</text>
  </svg>
  <g font-family="-apple-system,BlinkMacSystemFont,Segoe UI,Arial,sans-serif">
    <text x="48" y="56" font-size="13" font-weight="600" letter-spacing="2" fill="${options.brandHex}">${escapeXml(options.eyebrow)}</text>
    <text x="48" y="184" font-size="21" font-weight="600" fill="${options.inkHex}">by santi020k</text>
    <text x="50" y="225" font-size="27" fill="${options.inkHex}">${escapeXml(options.headlineLine1)}</text>
    <text x="50" y="260" font-size="27" fill="${options.inkHex}">${escapeXml(options.headlineLine2)}</text>
    <path d="M50 287H642" stroke="${options.brandHex}" stroke-opacity=".3"/>
    <text x="50" y="320" font-family="ui-monospace,monospace" font-size="13" letter-spacing="1" fill="${options.brandHex}">${escapeXml(options.repoPath)}</text>
  </g>
  <g transform="translate(989 180)" fill="none" stroke="${options.brandHex}" aria-hidden="true">
${rings}
  </g>
</svg>
`;
}
