// Reborn's page routes, known at build time. Only the file names are read: the `?route-key`
// query resolves every match to one empty module (`routeKeyPlugin` in classic/vite.config.ts),
// so no Reborn page code enters the classic build.
import { toRebornPageRoutes } from "./paths";

const rebornPages = import.meta.glob("../../../src/routes/**/+page.svelte", {
  eager: true,
  query: "?route-key"
});

/** Route ids of Reborn's pages, such as `/card/[region]/[id]`. */
export const rebornPageRoutes: readonly string[] = toRebornPageRoutes(Object.keys(rebornPages));
