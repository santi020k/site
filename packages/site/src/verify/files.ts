import { realpath, stat } from "node:fs/promises";
import path from "node:path";

/** Host configuration files Cloudflare reads but never serves. */
const HIDDEN_FILES = new Set(["_headers", "_redirects", "_routes.json"]);

export function isInside(root: string, target: string): boolean {
  const relative = path.relative(root, target);
  return relative !== "" && relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

export function resolveRoot(root: string): Promise<string> {
  return realpath(root).catch(() => path.resolve(root));
}

// Both preview and audit receive a canonical root. A link can point to another
// public asset, but it cannot make a host configuration file public.
export async function resolveExistingFile(root: string, candidates: readonly string[]): Promise<string | null> {
  for (const candidate of candidates) {
    // biome-ignore lint/performance/noAwaitInLoops: resolve candidates in priority order and stop on the first match.
    const file = await resolveAsset(root, path.resolve(root, candidate));
    if (file) return file;
  }
  return null;
}

async function resolveAsset(root: string, target: string): Promise<string | null> {
  if (!isInside(root, target) || HIDDEN_FILES.has(path.relative(root, target).toLowerCase())) return null;
  const file = await resolveRegularFile(root, target);
  return file && !HIDDEN_FILES.has(path.relative(root, file).toLowerCase()) ? file : null;
}

export function resolveHeadersFile(root: string): Promise<string | null> {
  return resolveRegularFile(root, path.join(root, "_headers"));
}

async function resolveRegularFile(root: string, target: string): Promise<string | null> {
  const file = await realpath(target).catch(() => null);
  if (!file || !isInside(root, file)) return null;
  const info = await stat(file).catch(() => null);
  return info?.isFile() ? file : null;
}
