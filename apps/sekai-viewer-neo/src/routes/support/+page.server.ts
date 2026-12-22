import { loadSupporters, supportersEnabled } from "#lib/server/supporters.js";
import type { PageServerLoad } from "./$types";

// The supporters stream in after the page: sekai-api never holds it up.
export const load: PageServerLoad = () => ({
  supportersEnabled: supportersEnabled(),
  supporters: loadSupporters()
});
