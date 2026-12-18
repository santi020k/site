import { renderLlmsTxt } from "@santi020k/site-astro";
import type { APIRoute } from "astro";
import { sitePackages } from "../lib/packages";

export const GET: APIRoute = () =>
  new Response(
    renderLlmsTxt({
      name: "Site by santi020k",
      sections: [
        {
          links: [
            { description: "Architecture overview and package matrix", href: "/", title: "Overview" },
            { description: "Five-step migration guide for Astro 7 sites", href: "/quickstart/", title: "Quickstart" },
            {
              description: "Reference for site-astro, site-feedback, site-verify, and site-brand",
              href: "/packages/",
              title: "Packages",
            },
            { description: "Privacy policy rendered with LegalShell", href: "/privacy/", title: "Privacy" },
          ],
          title: "Documentation",
        },
        {
          links: sitePackages.map((pkg) => ({
            description: pkg.description,
            href: `/packages/${pkg.slug}/`,
            title: pkg.name,
          })),
          title: "Package guides",
        },
      ],
      siteUrl: "https://site.santi020k.com",
      summary:
        "Shared Astro integration, Lumen UI document shell, Observatory feedback kit, static artifact verifier, and brand asset generators.",
    }),
    { headers: { "Content-Type": "text/plain; charset=utf-8" } },
  );
