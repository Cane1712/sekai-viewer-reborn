import { load as rebornLoad } from "#media-lab/routes/live2d/+page.server.js";
import type { PageServerData as RebornData } from "#media-lab-types/live2d/$types.js";
import { callRebornLoad, withoutCookies } from "@platform/ui-classic/server/reborn-load";
import type { PageServerLoad } from "./$types";

// Reborn's load falls back to the saved region cookie without `?region=`. The classic page is the
// same for every visitor, so the load sees no cookie: `?region=` or the default region names the
// characters, and the page moves a visitor with another saved region to its `?region=` URL.
export const load: PageServerLoad = (event) =>
  callRebornLoad<RebornData>(rebornLoad, withoutCookies(event));
