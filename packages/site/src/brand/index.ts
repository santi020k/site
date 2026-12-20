import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const TILE_PATTERN = /\s*<rect id="tile"[^>]*fill="(#[\da-f]{6})"[^>]*\/>/iu;
const SVG_OPEN_TAG = /<svg\b[^>]*>/iu;
const VIEW_BOX_PATTERN = /\bviewBox="([^"]+)"/u;

function formatNumber(value: number): string {
  return String(Number(value.toFixed(4)));
}

function readViewBox(svgOpenTag: string): [number, number, number, number] {
  const values =
    VIEW_BOX_PATTERN.exec(svgOpenTag)?.[1]
      ?.trim()
      .split(/[\s,]+/u)
      .map(Number) ?? [];
  const [minX, minY, width, height] = values;
  if (
    values.length !== 4 ||
    minX === undefined ||
    minY === undefined ||
    width === undefined ||
    height === undefined ||
    !values.every(Number.isFinite) ||
    width <= 0 ||
    height <= 0
  ) {
    throw new Error('The favicon SVG root needs a numeric viewBox (for example viewBox="0 0 56 56")');
  }
  return [minX, minY, width, height];
}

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
  const svgOpenTag = SVG_OPEN_TAG.exec(faviconSvg)?.[0];
  if (!svgOpenTag) {
    throw new Error("The favicon source is not an SVG document");
  }
  const [minX, minY, width, height] = readViewBox(svgOpenTag);

  const geometry = faviconSvg.replace(TILE_PATTERN, "");
  const maskIconSvg = geometry.replace(/fill="#[\da-f]{6}"/giu, 'fill="#000000"');

  // Extend the tile to the edges and pad by 1/14 of the size per side (56 -> 64, matching the original
  // generate-icons scripts) so the symbol stays inside the maskable icon's 80% safe circle.
  const pad = Math.max(width, height) / 14;
  const box = [minX - pad, minY - pad, width + pad * 2, height + pad * 2].map(formatNumber);
  const [x, y, paddedWidth, paddedHeight] = box;
  const maskableIconSvg = faviconSvg
    .replace(svgOpenTag, svgOpenTag.replace(VIEW_BOX_PATTERN, `viewBox="${box.join(" ")}"`))
    .replace(
      TILE_PATTERN,
      `\n  <rect x="${x}" y="${y}" width="${paddedWidth}" height="${paddedHeight}" fill="${tileColor}"/>`,
    );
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
  const size = options.appleTouchSize ?? 180;
  if (!Number.isInteger(size) || size < 16 || size > 1024) {
    throw new RangeError(`appleTouchSize must be an integer between 16 and 1024, received ${size}`);
  }
  const source = await readFile(options.faviconPath, "utf8");
  const { maskIconSvg, maskableIconSvg } = deriveIconAssets(source);

  const maskIconPath = path.join(options.outputDir, "mask-icon.svg");
  const maskableIconPath = path.join(options.outputDir, "maskable-icon.svg");
  const appleTouchIconPath = path.join(options.outputDir, "apple-touch-icon.png");

  // Loaded lazily so the pure SVG helpers work even where sharp's prebuilt binary is unavailable.
  const { default: sharp } = await import("sharp");
  // The maskable icon's full-bleed tile keeps the PNG opaque (iOS shows transparent pixels as black).
  const pngBuffer = await sharp(Buffer.from(maskableIconSvg)).resize(size, size).png().toBuffer();

  await mkdir(options.outputDir, { recursive: true });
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
  // Colors and path data land in attributes, so escape them like the text content.
  const accent = escapeXml(options.accentHex);
  const brand = escapeXml(options.brandHex);
  const ink = escapeXml(options.inkHex);
  const markAccent = escapeXml(options.markAccentPath);
  const markPrimary = escapeXml(options.markPrimaryPath);
  const surface = escapeXml(options.surfaceHex);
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
  <rect x="1" y="1" width="1198" height="358" rx="22" fill="${surface}" stroke="${brand}" stroke-opacity=".24"/>
  <path d="M778 25V335" stroke="${brand}" stroke-opacity=".16"/>
  <svg x="48" y="86" width="280" height="72" viewBox="0 0 140 36" aria-hidden="true">
    <g transform="translate(-4 -4.4) scale(.8)" fill="${ink}">
      <path id="mark" d="${markPrimary}"/>
      <path fill="${accent}" d="${markAccent}"/>
    </g>
    <text x="46" y="28.5" font-family="-apple-system,BlinkMacSystemFont,Segoe UI,Arial,sans-serif" font-size="30" font-weight="800" letter-spacing="-0.8" fill="${ink}">${escapeXml(options.name)}</text>
  </svg>
  <g font-family="-apple-system,BlinkMacSystemFont,Segoe UI,Arial,sans-serif">
    <text x="48" y="56" font-size="13" font-weight="600" letter-spacing="2" fill="${brand}">${escapeXml(options.eyebrow)}</text>
    <text x="48" y="184" font-size="21" font-weight="600" fill="${ink}">by santi020k</text>
    <text x="50" y="225" font-size="27" fill="${ink}">${escapeXml(options.headlineLine1)}</text>
    <text x="50" y="260" font-size="27" fill="${ink}">${escapeXml(options.headlineLine2)}</text>
    <path d="M50 287H642" stroke="${brand}" stroke-opacity=".3"/>
    <text x="50" y="320" font-family="ui-monospace,monospace" font-size="13" letter-spacing="1" fill="${brand}">${escapeXml(options.repoPath)}</text>
  </g>
  <g transform="translate(989 180)" fill="none" stroke="${brand}" aria-hidden="true">
${rings}
  </g>
</svg>
`;
}
