// The rows Reborn's load leaves out are awaited so the page renders whole on the server.
import { error } from "@sveltejs/kit";
import { load as rebornLoad } from "#reborn-routes/character/[region]/[id]/+page.server.js";
import type { PageServerData as RebornData } from "#reborn-types/character/[region]/[id]/$types.js";
import { getVisibleRomanizedName } from "#lib/domain/character.js";
import type { SupportedRegion } from "#lib/domain/regions.js";
import { normalizeRegion } from "#lib/i18n/region.js";
import { parseRouteId } from "#lib/route-id.js";
import { getMasterApiBaseUrl } from "#lib/server/config.js";
import { readSpoilerQuery } from "#lib/spoiler-query.js";
import {
  loadClassicCharacter,
  type ClassicCharacterPayload
} from "#classic/server/character-classic-detail.js";
import { callRebornLoad } from "@platform/ui-classic/server/reborn-load";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async (event) => {
  const characterId = parseRouteId(event.params.id);
  if (characterId === null) error(404, "Not found");
  const [reborn, classic] = await Promise.all([
    callRebornLoad<RebornData>(rebornLoad, event),
    loadClassicCharacter(
      getMasterApiBaseUrl(),
      normalizeRegion(event.params.region),
      characterId,
      readSpoilerQuery(event.url.searchParams)
    ).catch((): ClassicCharacterPayload => ({ character: null, loadFailed: true }))
  ]);
  const region = reborn.region;
  const rebornPayload = await reborn.payload;
  // The regions that have the character; Reborn's list always names the current region.
  const regions = await Promise.resolve(reborn.availableRegions).catch((): SupportedRegion[] => [
    region
  ]);
  const missing = classic.character === null && !classic.loadFailed;
  const elsewhere = regions.filter((other) => other !== region);
  // A character no region has is not a page; one only another region has keeps the page, with
  // links to those regions.
  if (missing && elsewhere.length === 0) error(404, "Not found");

  const rebornCharacter = rebornPayload.character as {
    name: string;
    romanizedName: string | null;
  } | null;

  return {
    region,
    characterId: reborn.characterId,
    payload: classic,
    // Hidden when it only repeats the name.
    romanizedName: rebornCharacter ? getVisibleRomanizedName(rebornCharacter) : null,
    regions: missing ? [] : regions,
    availableIn: missing ? elsewhere : [],
    characterRanks: reborn.characterRanks,
    characterMissions: reborn.characterMissions
  };
};
