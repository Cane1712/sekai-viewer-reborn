// The three Reborn apps' page routes, known at build time. Only the file names are read: the
// `?route-key` query resolves every match to one empty module (`routeKeyPlugin` in
// vite.config.ts), so no Reborn page code enters the classic build.
import { toRebornPageRoutes } from "./paths";
import type { RebornApp } from "./reborn-apps";

// Vite reads the glob options as written, so each call spells them out.
const contentPages = import.meta.glob("../../../content-site/src/routes/**/+page.svelte", {
  eager: true,
  query: "?route-key"
});
const toolsPages = import.meta.glob("../../../tools-site/src/routes/**/+page.svelte", {
  eager: true,
  query: "?route-key"
});
const mediaLabPages = import.meta.glob("../../../media-lab-site/src/routes/**/+page.svelte", {
  eager: true,
  query: "?route-key"
});

/** Route ids of each Reborn app's pages, such as `/card/[region]/[id]`. */
export const rebornPageRoutes: Readonly<Record<RebornApp, readonly string[]>> = {
  content: toRebornPageRoutes(Object.keys(contentPages)),
  tools: toRebornPageRoutes(Object.keys(toolsPages)),
  mediaLab: toRebornPageRoutes(Object.keys(mediaLabPages))
};
