import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";

// Serve the shipped module guides at their original URLs.
const packageDocs = defineCollection({
  loader: glob({
    base: "../../packages/site/docs",
    generateId: ({ entry }) => `site-${entry.replace(/\.md$/u, "")}`,
    pattern: "*.md",
  }),
});

export const collections = { packageDocs };
