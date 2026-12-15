/**
 * The site may be served from a subfolder (e.g. GitHub Pages: /poisoned-skills/).
 * Vite exposes that as import.meta.env.BASE_URL ("/" on Vercel and in development).
 */
export const BASE_URL = import.meta.env.BASE_URL;

/** Router basename: the base without its trailing slash ("" at the root). */
export const ROUTER_BASENAME = BASE_URL.replace(/\/$/, '');

/** Resolve a root-relative public path ("/datasets/...") against the deployment base. */
export function publicUrl(path: string): string {
  return BASE_URL + path.replace(/^\//, '');
}
