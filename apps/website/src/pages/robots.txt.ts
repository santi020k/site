import { renderRobotsTxt } from "@santi020k/site-astro";
import type { APIRoute } from "astro";

export const GET: APIRoute = () =>
  new Response(renderRobotsTxt("https://site.santi020k.com"), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
