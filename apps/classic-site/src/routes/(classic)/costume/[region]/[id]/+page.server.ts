import { error } from "@sveltejs/kit";
import { load as rebornLoad } from "#content/routes/costume/[region]/[id]/+page.server.js";
import type { PageServerData as RebornData } from "#content-types/costume/[region]/[id]/$types.js";
import { getMasterApiBaseUrl } from "#content/lib/server/config.js";
import { fetchCostumeOutfitDetail } from "#content/lib/server/costumes.js";
import { readSpoilerQuery } from "#content/lib/spoiler-query.js";
import { callRebornLoad } from "@platform/ui-classic/server/reborn-load";
import type { PageServerLoad } from "./$types";

/**
 * For an outfit this region lacks: `["jp"]` when JP has it (the other regions follow JP), `[]`
 * when JP lacks it too, null when JP could not say.
 */
const findElsewhere = async (
  region: string,
  id: string,
  spoiler: boolean
): Promise<string[] | null> => {
  const numericId = Number(id);
  if (region === "jp" || !Number.isSafeInteger(numericId)) return [];
  try {
    const item = await fetchCostumeOutfitDetail(getMasterApiBaseUrl(), "jp", numericId, spoiler);
    return item === null ? [] : ["jp"];
  } catch {
    return null;
  }
};

// Awaited so the page renders on the server. An outfit no region has answers with a 404 status;
// one only JP has keeps the page, which links there.
export const load: PageServerLoad = async (event) => {
  const reborn = await callRebornLoad<RebornData>(rebornLoad, event);
  const payload = await reborn.payload;
  let availableIn: string[] = [];
  if (payload.status === "notFound") {
    const spoiler = readSpoilerQuery(event.url.searchParams);
    const elsewhere = await findElsewhere(reborn.region, reborn.id, spoiler);
    if (elsewhere !== null && elsewhere.length === 0) error(404, "Not found");
    availableIn = elsewhere ?? [];
  }
  return { ...reborn, payload, availableIn };
};
