/* Retires the original viewer's service worker.
 *
 * That worker answers every page load on its origin from its own cache, so a returning visitor
 * would never see this site. It is registered at `/service-worker.js`, which the browser checks
 * for a new version on each visit; this file is that new version. It takes over at once, removes
 * the original viewer's caches and the registration, and reloads the open pages from the server.
 * This site never registers it: its own worker is `/sw.js`.
 */

/** The worker's own global: this folder is type-checked as page code. @type {any} */
const worker = self;

// The cache of this site's own worker.
const isKept = (/** @type {string} */ name) => name.startsWith("story-assets");

const deleteOldCaches = async () => {
  try {
    const names = await caches.keys();
    await Promise.allSettled(
      names.filter((name) => !isKept(name)).map((name) => caches.delete(name))
    );
  } catch {
    // Left-over caches only take space; the visitor must still reach the site.
  }
};

worker.addEventListener("install", (/** @type {any} */ event) => {
  event.waitUntil(worker.skipWaiting());
});

worker.addEventListener("activate", (/** @type {any} */ event) => {
  event.waitUntil(
    (async () => {
      await worker.clients.claim();
      await deleteOldCaches();
      const pages = await worker.clients.matchAll({ type: "window" });
      await worker.registration.unregister();
      // Not awaited: a page load can wait for this event to end.
      for (const page of pages) page.navigate(page.url).catch(() => {});
    })()
  );
});
