import { afdianEnabled, loadAfdianSupporters } from "#lib/server/afdian.js";
import { kofiEnabled, loadKofiSupporters } from "#lib/server/kofi.js";
import { loadSupporters, supportersEnabled } from "#lib/server/patreon.js";
import type { SupporterSite } from "#lib/supporters.js";
import type { PageServerLoad } from "./$types";

// The supporters stream in after the page: no donation site holds it up.
export const load: PageServerLoad = () => ({
  supportersEnabled: supportersEnabled() || kofiEnabled() || afdianEnabled(),
  supporters: Promise.all([loadSupporters(), loadKofiSupporters(), loadAfdianSupporters()]).then(
    ([patreon, kofi, afdian]): SupporterSite[] =>
      [
        { site: "Patreon" as const, tiers: patreon ?? [] },
        { site: "Ko-fi" as const, tiers: kofi ?? [] },
        { site: "afdian" as const, tiers: afdian ?? [] }
      ].filter((entry) => entry.tiers.length > 0)
  )
});
