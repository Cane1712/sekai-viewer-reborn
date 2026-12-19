import { kofiEnabled, loadKofiSupporters } from "#lib/server/kofi.js";
import { loadSupporters, supportersEnabled } from "#lib/server/patreon.js";
import type { SupporterSite } from "#lib/supporters.js";
import type { PageServerLoad } from "./$types";

// The supporters stream in after the page: Patreon and Ko-fi never hold it up.
export const load: PageServerLoad = () => ({
  supportersEnabled: supportersEnabled() || kofiEnabled(),
  supporters: Promise.all([loadSupporters(), loadKofiSupporters()]).then(
    ([patreon, kofi]): SupporterSite[] =>
      [
        { site: "Patreon" as const, tiers: patreon ?? [] },
        { site: "Ko-fi" as const, tiers: kofi ?? [] }
      ].filter((entry) => entry.tiers.length > 0)
  )
});
