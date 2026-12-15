// The `?route-key` query resolves every match to one empty module (`routeKeyPlugin`), so no
// Reborn page code enters this build.
import { toRebornPageRoutes } from "./paths";

const rebornPages = import.meta.glob("../../../src/routes/**/+page.svelte", {
  eager: true,
  query: "?route-key"
});

/** Such as `/card/[region]/[id]`. */
export const rebornPageRoutes: readonly string[] = toRebornPageRoutes(Object.keys(rebornPages));
