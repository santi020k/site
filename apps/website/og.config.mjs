import { readFileSync } from "node:fs";
import { definePresetConfig } from "@santi020k/og/presets";
import { sitePackages } from "./src/lib/packages.ts";
import {
  homePage,
  packagePage,
  packagesPage,
  privacyPage,
  quickstartPage,
  siteCatalog,
  siteName,
} from "./src/lib/seo.ts";

// Read the badge version from the published package.
const packageManifest = "../../packages/site/package.json";
const { version } = JSON.parse(readFileSync(new URL(packageManifest, import.meta.url), "utf8"));

export default definePresetConfig({
  cache: {
    sourceRoot: "../..",
    sources: ["og.config.mjs", packageManifest, "public/favicon.svg", "src/lib/packages.ts", "src/lib/seo.ts"],
  },
  cards: [
    siteCatalog.card(homePage, {
      data: ({ title }) => ({
        badge: `v${version} · MIT`,
        description: "Shared Astro shell, Observatory feedback, static verification, and deterministic brand assets.",
        eyebrow: "Astro · Lumen UI · OG · Observatory",
        title,
        variant: "product",
      }),
    }),
    siteCatalog.card(quickstartPage, {
      data: ({ title }) => ({
        badge: "Guide",
        description: "Set up Site in six steps, from the first install to browser tests.",
        title,
        variant: "docs",
      }),
    }),
    siteCatalog.card(packagesPage, {
      data: ({ title }) => ({
        badge: "4 modules",
        description: "One npm package with four modules. Import only what you need.",
        title,
        variant: "docs",
      }),
    }),
    ...sitePackages.map((pkg) =>
      siteCatalog.card(packagePage(pkg), {
        // The full import path is wider than the card and would break in the middle of a word.
        data: () => ({
          badge: pkg.tag,
          description: pkg.cardDescription,
          title: pkg.name.replace("@santi020k/", ""),
          variant: "docs",
        }),
      }),
    ),
    siteCatalog.card(privacyPage, {
      data: ({ title }) => ({
        badge: "LegalShell demo",
        description: "This website has no accounts, tracking cookies or ad beacons.",
        title,
        variant: "docs",
      }),
    }),
  ],
  clean: true,
  outputDirectory: "public/og",
  preset: {
    brand: {
      domain: "site.santi020k.com",
      logo: "public/favicon.svg",
      name: siteName,
    },
    decoration: (_data, _context, { accent, theme }) => `
      <g transform="translate(790 160)">
        <rect width="330" height="340" rx="40" fill="${accent}" opacity="0.11"/>
        <rect x="26" y="26" width="278" height="46" rx="14" fill="${theme.panel}" stroke="${accent}" stroke-opacity="0.34"/>
        <circle cx="50" cy="49" r="7" fill="${accent}" opacity="0.78"/>
        <rect x="70" y="44" width="108" height="10" rx="5" fill="${accent}" opacity="0.30"/>
        <rect x="26" y="88" width="84" height="226" rx="16" fill="${theme.panel}" stroke="${accent}" stroke-opacity="0.34"/>
        <rect x="40" y="108" width="56" height="8" rx="4" fill="${accent}" opacity="0.35"/>
        <rect x="40" y="128" width="44" height="8" rx="4" fill="${accent}" opacity="0.22"/>
        <rect x="40" y="148" width="52" height="8" rx="4" fill="${accent}" opacity="0.22"/>
        <rect x="126" y="88" width="178" height="142" rx="16" fill="${theme.panel}" stroke="${accent}" stroke-opacity="0.34"/>
        <rect x="144" y="110" width="120" height="12" rx="6" fill="${theme.foreground}" opacity="0.82"/>
        <rect x="144" y="134" width="142" height="9" rx="4.5" fill="${accent}" opacity="0.25"/>
        <rect x="144" y="152" width="112" height="9" rx="4.5" fill="${accent}" opacity="0.25"/>
        <rect x="126" y="246" width="178" height="68" rx="16" fill="#1b1a4b"/>
        <rect x="144" y="268" width="96" height="24" rx="8" fill="#f5bc4a"/>
      </g>`,
    theme: {
      accent: "#363396",
      background: "#f5f5fa",
      foreground: "#161533",
      muted: "#46456b",
      panel: "#ffffff",
    },
    variant: "product",
  },
  routeManifest: {
    cacheBust: true,
    publicPath: "/og",
  },
});
