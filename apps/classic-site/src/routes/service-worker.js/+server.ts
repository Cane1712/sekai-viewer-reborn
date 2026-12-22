import retireWorker from "#classic/legacy-viewer/retire-worker.js?raw";
import type { RequestHandler } from "./$types";

// The address of the original viewer's service worker, which browsers that used it still check.
// A route rather than a static file for the `no-cache`: Cloudflare caches `.js` files by default.
// `vite dev` answers this address itself, with 404; it works in a build.
export const GET = (() =>
  new Response(retireWorker, {
    headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-cache" }
  })) satisfies RequestHandler;
