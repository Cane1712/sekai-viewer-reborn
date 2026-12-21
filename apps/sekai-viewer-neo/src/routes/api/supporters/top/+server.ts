import { json } from "@sveltejs/kit";
import { loadKofiSupporters } from "#lib/server/kofi.js";
import { loadSupporters } from "#lib/server/patreon.js";
import { topSupporters, type SupporterSite } from "#lib/supporters.js";
import type { RequestHandler } from "./$types";

/** The top tier's names, for Special thanks on Now and in Settings; null when there are none. */
export const GET: RequestHandler = async ({ setHeaders }) => {
  const [patreon, kofi] = await Promise.all([loadSupporters(), loadKofiSupporters()]);
  const sites: SupporterSite[] = [
    { site: "Patreon", tiers: patreon ?? [] },
    { site: "Ko-fi", tiers: kofi ?? [] }
  ];
  setHeaders({ "cache-control": "public, max-age=600" });
  return json(topSupporters(sites));
};
